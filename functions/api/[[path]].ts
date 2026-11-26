/**
 * Cloudflare Pages Function handling all /api/* routes natively on Cloudflare's edge:
 * - GET  /api/health
 * - GET  /api/cloud/status
 * - GET  /api/cloud/load
 * - POST /api/cloud/sync
 * - POST /api/auth/google
 * - POST /api/tts
 */

interface Env {
  DB?: {
    prepare: (sql: string) => {
      bind: (...params: unknown[]) => {
        first: <T = Record<string, unknown>>() => Promise<T | null>;
        run: () => Promise<{ success: boolean }>;
      };
    };
  };
  KV?: {
    get: (key: string) => Promise<string | null>;
    put: (key: string, value: string) => Promise<void>;
  };
  VITE_GOOGLE_CLIENT_ID?: string;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    },
  });
}

export const onRequest = async (context: {
  request: Request;
  env: Env;
  params: { path?: string[] | string };
}): Promise<Response> => {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return jsonResponse({ ok: true }, 200);
  }

  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api/, '');

  if (route === '/health' && request.method === 'GET') {
    return jsonResponse({
      status: 'ok',
      app: 'Fuji Japanese Academy API (Cloudflare Pages)',
      googleConfigured: Boolean(env.VITE_GOOGLE_CLIENT_ID?.trim()),
      d1Configured: Boolean(env.DB),
      kvConfigured: Boolean(env.KV),
    });
  }

  if (route === '/cloud/status' && request.method === 'GET') {
    return jsonResponse({
      googleConfigured: Boolean(env.VITE_GOOGLE_CLIENT_ID?.trim()),
      cloudflareConfigured: Boolean(env.DB || env.KV),
      d1Configured: Boolean(env.DB),
      kvConfigured: Boolean(env.KV),
    });
  }

  if (route === '/auth/google' && request.method === 'POST') {
    let body: { credential?: string } = {};
    try {
      body = (await request.json()) as { credential?: string };
    } catch {
      return jsonResponse({ success: false, error: 'Invalid JSON body.' }, 400);
    }

    const credential = body.credential;
    if (!credential) {
      return jsonResponse({ success: false, error: 'Missing Google credential token.' }, 400);
    }

    try {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      if (!verifyRes.ok) {
        return jsonResponse({ success: false, error: 'Invalid or expired Google token.' }, 401);
      }

      const payload = (await verifyRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
        aud?: string;
      };

      const expectedClientId = env.VITE_GOOGLE_CLIENT_ID?.trim();
      if (expectedClientId && payload.aud !== expectedClientId) {
        return jsonResponse({ success: false, error: 'Google Client ID mismatch.' }, 401);
      }

      if (!payload.sub || !payload.email) {
        return jsonResponse({ success: false, error: 'Incomplete Google user profile.' }, 400);
      }

      const user = {
        sub: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split('@')[0],
        picture: payload.picture,
      };

      if (env.DB) {
        await env.DB.prepare(
          `INSERT INTO users (google_sub, email, name, avatar_url, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(google_sub) DO UPDATE SET
             email = excluded.email,
             name = excluded.name,
             avatar_url = excluded.avatar_url,
             updated_at = excluded.updated_at`
        )
          .bind(user.sub, user.email, user.name, user.picture || '', new Date().toISOString())
          .run()
          .catch(() => {});
      }

      return jsonResponse({ success: true, user });
    } catch {
      return jsonResponse({ success: false, error: 'Google authentication verification failed.' }, 500);
    }
  }

  if (route === '/cloud/load' && request.method === 'GET') {
    const userId = (url.searchParams.get('userId') || '').trim();
    if (!env.DB && !env.KV) {
      return jsonResponse({ found: false, configured: false });
    }
    if (!userId) {
      return jsonResponse({ found: false, configured: true, error: 'userId is required.' }, 400);
    }

    try {
      if (env.DB) {
        const row = await env.DB.prepare(
          'SELECT payload_json FROM user_progress WHERE user_id = ? LIMIT 1'
        )
          .bind(userId)
          .first<{ payload_json?: string }>();
        if (row?.payload_json) {
          return jsonResponse({
            found: true,
            configured: true,
            source: 'd1',
            data: JSON.parse(row.payload_json),
          });
        }
      }

      if (env.KV) {
        const raw = await env.KV.get(`fuji_user_${userId}`);
        if (raw) {
          return jsonResponse({
            found: true,
            configured: true,
            source: 'kv',
            data: JSON.parse(raw),
          });
        }
      }

      return jsonResponse({ found: false, configured: true });
    } catch {
      return jsonResponse({ found: false, configured: true, error: 'Cloudflare load error.' }, 500);
    }
  }

  if (route === '/cloud/sync' && request.method === 'POST') {
    if (!env.DB && !env.KV) {
      return jsonResponse({ synced: false, configured: false });
    }

    let body: { userId?: string; payload?: unknown } = {};
    try {
      body = (await request.json()) as { userId?: string; payload?: unknown };
    } catch {
      return jsonResponse({ synced: false, configured: true, error: 'Invalid JSON body.' }, 400);
    }

    if (!body.userId || !body.payload) {
      return jsonResponse(
        { synced: false, configured: true, error: 'userId and payload are required.' },
        400
      );
    }

    try {
      const serialized = JSON.stringify(body.payload);
      const nowIso = new Date().toISOString();
      let d1Ok = false;
      let kvOk = false;

      if (env.DB) {
        const res = await env.DB.prepare(
          `INSERT INTO user_progress (user_id, payload_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at`
        )
          .bind(body.userId, serialized, nowIso)
          .run();
        d1Ok = Boolean(res?.success);
      }

      if (env.KV) {
        await env.KV.put(`fuji_user_${body.userId}`, serialized);
        kvOk = true;
      }

      return jsonResponse(
        { synced: d1Ok || kvOk, configured: true, d1Synced: d1Ok, kvSynced: kvOk },
        d1Ok || kvOk ? 200 : 502
      );
    } catch {
      return jsonResponse({ synced: false, configured: true, error: 'Cloudflare sync error.' }, 500);
    }
  }

  if (route === '/tts' && request.method === 'POST') {
    return jsonResponse({
      fallback: true,
      message: 'Using browser speech synthesis.',
    });
  }

  return jsonResponse({ error: `Unknown API route: ${route}` }, 404);
};
