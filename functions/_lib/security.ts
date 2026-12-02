export interface D1PreparedStatement {
  bind: (...params: unknown[]) => {
    first: <T = Record<string, unknown>>() => Promise<T | null>;
    all: <T = Record<string, unknown>>() => Promise<{ results: T[] }>;
    run: () => Promise<{ success: boolean }>;
  };
}

export interface D1DatabaseLike {
  prepare: (sql: string) => D1PreparedStatement;
}

export interface KVNamespaceLike {
  get: (key: string) => Promise<string | null>;
  put: (key: string, value: string, options?: { expirationTtl?: number }) => Promise<void>;
}

export interface Env {
  DB?: D1DatabaseLike;
  KV?: KVNamespaceLike;
  ASSETS?: {
    fetch: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
  };
  VITE_GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  APP_URL?: string;
  GEMINI_API_KEY?: string;
  GEMINI_MODEL?: string;
  GEMINI_EXAM_MODEL?: string;
  GEMINI_FAST_MODEL?: string;
  GOOGLE_TTS_API_KEY?: string;
  CASHFREE_APP_ID?: string;
  VITE_CASHFREE_APP_ID?: string;
  CASHFREE_SECRET_KEY?: string;
  CASHFREE_ENV?: string;
  RESEARCH_CRON_SECRET?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  EMAIL_SEND?: {
    send: (message: unknown) => Promise<void>;
  };
  ENVIRONMENT?: string;
  NODE_ENV?: string;
  CF_PAGES?: string;
}

export function getAllowedOrigin(request: Request, env: Env): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) return null;

  try {
    const reqUrl = new URL(request.url);
    if (origin === reqUrl.origin) {
      return origin;
    }
    if (env.APP_URL) {
      const appOrigin = new URL(env.APP_URL).origin;
      if (origin === appOrigin) {
        return origin;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const allowedOrigin = getAllowedOrigin(request, env);
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-research-cron-secret',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS',
  };

  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Credentials'] = 'true';
  }

  return headers;
}

export function jsonResponse(
  request: Request,
  env: Env,
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...buildCorsHeaders(request, env),
      ...extraHeaders,
    },
  });
}

export function handleCorsPreflight(request: Request, env: Env): Response {
  const origin = request.headers.get('Origin');
  if (origin && !getAllowedOrigin(request, env)) {
    return new Response(JSON.stringify({ error: 'Origin not allowed' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json', Vary: 'Origin' },
    });
  }
  return new Response(null, {
    status: 204,
    headers: buildCorsHeaders(request, env),
  });
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export async function checkRateLimit(
  env: Env,
  key: string,
  limit: number,
  windowSeconds: number
): Promise<{ allowed: boolean; remaining: number }> {
  if (!env.KV) {
    return { allowed: true, remaining: limit };
  }

  const bucketKey = `rl:${key}:${Math.floor(Date.now() / (windowSeconds * 1000))}`;
  try {
    const currentRaw = await env.KV.get(bucketKey);
    const current = currentRaw ? parseInt(currentRaw, 10) || 0 : 0;
    if (current >= limit) {
      return { allowed: false, remaining: 0 };
    }
    await env.KV.put(bucketKey, String(current + 1), {
      expirationTtl: Math.max(60, windowSeconds * 2),
    });
    return { allowed: true, remaining: Math.max(0, limit - current - 1) };
  } catch {
    return { allowed: true, remaining: limit };
  }
}

export function isLocalDevRequest(request: Request, env: Env): boolean {
  if (env.ENVIRONMENT === 'production' || env.NODE_ENV === 'production' || env.CF_PAGES === '1') {
    return false;
  }
  try {
    const hostname = new URL(request.url).hostname;
    return hostname === 'localhost' || hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export async function readJsonBodyWithLimit<T = Record<string, unknown>>(
  request: Request,
  maxBytes = 1_048_576
): Promise<{ ok: true; data: T } | { ok: false; status: number; error: string }> {
  const contentLength = request.headers.get('Content-Length');
  if (contentLength) {
    const declared = parseInt(contentLength, 10);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: `Request body exceeds ${maxBytes} bytes limit.` };
    }
  }

  let rawText = '';
  try {
    rawText = await request.text();
  } catch {
    return { ok: false, status: 400, error: 'Failed to read request body.' };
  }

  const byteLength = new TextEncoder().encode(rawText).byteLength;
  if (byteLength > maxBytes) {
    return { ok: false, status: 413, error: `Request body exceeds ${maxBytes} bytes limit.` };
  }

  if (!rawText.trim()) {
    return { ok: true, data: {} as T };
  }

  try {
    const parsed = JSON.parse(rawText) as T;
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON body.' };
  }
}

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string,
  env: Env,
  request?: Request
): Promise<{ success: boolean; status?: number; devBypass?: boolean; error?: string }> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    if (request && !isLocalDevRequest(request, env)) {
      return {
        success: false,
        status: 503,
        error: 'TURNSTILE_SECRET_KEY is not configured on the server.',
      };
    }
    return { success: true, devBypass: true };
  }
  if (!token) {
    return { success: false, status: 400, error: 'Turnstile token is required.' };
  }

  try {
    const formData = new URLSearchParams();
    formData.set('secret', secret);
    formData.set('response', token);
    if (remoteIp && remoteIp !== 'unknown') {
      formData.set('remoteip', remoteIp);
    }

    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });
    if (!res.ok) {
      return { success: false, status: 502, error: 'Turnstile verification service error.' };
    }
    const result = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!result.success) {
      return { success: false, status: 400, error: 'Turnstile challenge failed.' };
    }
    return { success: true };
  } catch {
    return { success: false, status: 500, error: 'Turnstile verification failed.' };
  }
}
