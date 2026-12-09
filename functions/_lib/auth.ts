import { getUserById, UserRole } from './db';
import { Env, jsonResponse } from './security';

export const SESSION_COOKIE_NAME = 'fuji_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  userId: string;
  googleSub?: string;
  email: string;
  name: string;
  avatarUrl?: string;
  role: UserRole;
  iat: number;
  exp: number;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array<ArrayBuffer> {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function getSigningKey(env: Env): Promise<CryptoKey | null> {
  const secret = env.SESSION_SECRET?.trim();
  if (!secret) return null;
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function signSessionToken(
  user: Omit<SessionPayload, 'iat' | 'exp'>,
  env: Env
): Promise<string | null> {
  const key = await getSigningKey(env);
  if (!key) return null;

  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    ...user,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };

  const payloadB64 = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = toBase64Url(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

export async function verifySessionToken(
  token: string,
  env: Env
): Promise<SessionPayload | null> {
  const key = await getSigningKey(env);
  if (!key) return null;

  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  try {
    const sigBytes = fromBase64Url(sigB64);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(payloadB64)
    );
    if (!valid) return null;

    const payloadBytes = fromBase64Url(payloadB64);
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as SessionPayload;
    const now = Math.floor(Date.now() / 1000);
    if (!parsed.userId || !parsed.exp || parsed.exp < now) {
      return null;
    }

    const role: UserRole =
      parsed.role === 'admin' || parsed.role === 'teacher' ? parsed.role : 'student';
    return { ...parsed, role };
  } catch {
    return null;
  }
}

export function parseCookie(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function createSessionCookieHeader(
  user: Omit<SessionPayload, 'iat' | 'exp'>,
  env: Env,
  requestUrl: string
): Promise<string | null> {
  const token = await signSessionToken(user, env);
  if (!token) return null;
  const isHttps = new URL(requestUrl).protocol === 'https:';
  const secureAttr = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly${secureAttr}; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}`;
}

export function clearSessionCookieHeader(requestUrl: string): string {
  const isHttps = new URL(requestUrl).protocol === 'https:';
  const secureAttr = isHttps ? '; Secure' : '';
  return `${SESSION_COOKIE_NAME}=; HttpOnly${secureAttr}; SameSite=Lax; Path=/; Max-Age=0`;
}

export async function getSession(request: Request, env: Env): Promise<SessionPayload | null> {
  const rawToken = parseCookie(request.headers.get('Cookie'), SESSION_COOKIE_NAME);
  if (!rawToken) return null;
  return verifySessionToken(rawToken, env);
}

export async function requireAuth(
  request: Request,
  env: Env
): Promise<{ session: SessionPayload; response?: never } | { session?: never; response: Response }> {
  const session = await getSession(request, env);
  if (!session) {
    return {
      response: jsonResponse(request, env, { error: 'Authentication required.' }, 401),
    };
  }
  return { session };
}

export async function requireRole(
  request: Request,
  env: Env,
  allowedRoles: UserRole[]
): Promise<{ session: SessionPayload; response?: never } | { session?: never; response: Response }> {
  const auth = await requireAuth(request, env);
  if (auth.response) return auth;
  if (!allowedRoles.includes(auth.session.role)) {
    return {
      response: jsonResponse(request, env, { error: 'Forbidden: insufficient permissions.' }, 403),
    };
  }
  return { session: auth.session };
}

export async function handleAuthMe(request: Request, env: Env): Promise<Response> {
  const session = await getSession(request, env);
  if (!session) {
    return jsonResponse(request, env, { authenticated: false }, 200);
  }
  const dbUser = await getUserById(env.DB, session.userId).catch(() => null);
  let activeSub: { plan_id?: string; expires_at?: string | null } | null = null;
  if (env.DB) {
    activeSub = await env.DB.prepare(
      `SELECT plan_id, expires_at FROM subscriptions
       WHERE user_id = ? AND status = 'active'
         AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
       ORDER BY created_at DESC LIMIT 1`
    )
      .bind(session.userId)
      .first<{ plan_id?: string; expires_at?: string | null }>()
      .catch(() => null);
  }
  return jsonResponse(request, env, {
    authenticated: true,
    user: {
      userId: session.userId,
      email: dbUser?.email || session.email,
      name: dbUser?.name || session.name,
      role: dbUser?.role || session.role,
      avatarUrl: dbUser?.avatarUrl || session.avatarUrl,
      targetLevel: dbUser?.targetLevel || 'N5',
      examDate: dbUser?.examDate || null,
      reminderOptIn: dbUser?.reminderOptIn ?? false,
      reminderTime: dbUser?.reminderTime || '09:00',
      isSubscribed: Boolean(activeSub),
      subscriptionPlan: activeSub?.plan_id || undefined,
      subscriptionExpiryDate: activeSub?.expires_at || undefined,
    },
  });
}

export function handleAuthLogout(request: Request, env: Env): Response {
  return jsonResponse(
    request,
    env,
    { success: true },
    200,
    { 'Set-Cookie': clearSessionCookieHeader(request.url) }
  );
}
