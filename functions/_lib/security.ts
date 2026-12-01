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
  VITE_GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_ID?: string;
  SESSION_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  APP_URL?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_TTS_API_KEY?: string;
  CASHFREE_APP_ID?: string;
  CASHFREE_SECRET_KEY?: string;
  CASHFREE_ENV?: string;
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
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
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

export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string,
  env: Env
): Promise<{ success: boolean; error?: string }> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { success: true };
  }
  if (!token) {
    return { success: false, error: 'Missing Turnstile verification token.' };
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
      return { success: false, error: 'Turnstile verification service error.' };
    }
    const result = (await res.json()) as { success?: boolean };
    if (!result.success) {
      return { success: false, error: 'Turnstile challenge failed.' };
    }
    return { success: true };
  } catch {
    return { success: false, error: 'Turnstile verification failed.' };
  }
}
