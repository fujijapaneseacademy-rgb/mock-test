/**
 * Netlify Serverless Function handling /api/* routes for Fuji Japanese Academy:
 * - GET  /api/health
 * - GET  /api/cloud/status
 * - GET  /api/cloud/load
 * - POST /api/cloud/sync
 * - POST /api/auth/google
 * - POST /api/tts (graceful fallback when GOOGLE_TTS_API_KEY is unset)
 */

interface NetlifyEvent {
  httpMethod: string;
  path: string;
  queryStringParameters?: Record<string, string | undefined>;
  body?: string | null;
}

function jsonResponse(statusCode: number, data: unknown) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    },
    body: JSON.stringify(data),
  };
}

function getCloudflareKvConfig() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const namespaceId = process.env.CLOUDFLARE_KV_NAMESPACE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !namespaceId || !apiToken) return null;
  return { accountId, namespaceId, apiToken };
}

function getCloudflareD1Config() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !databaseId || !apiToken) return null;
  return { accountId, databaseId, apiToken };
}

async function queryCloudflareD1(sql: string, params: unknown[] = []) {
  const d1 = getCloudflareD1Config();
  if (!d1) return null;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${d1.accountId}/d1/database/${d1.databaseId}/query`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${d1.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql, params }),
    }
  );
  if (!res.ok) {
    throw new Error(`D1 query failed with status ${res.status}`);
  }
  return (await res.json()) as {
    success: boolean;
    result?: Array<{ results?: Array<Record<string, any>>; success: boolean }>;
  };
}

export async function handler(event: NetlifyEvent) {
  if (event.httpMethod === 'OPTIONS') {
    return jsonResponse(200, { ok: true });
  }

  // Normalize path whether invoked via /.netlify/functions/api/... or /api/...
  const route = event.path
    .replace(/^\/\.netlify\/functions\/api/, '')
    .replace(/^\/api/, '');

  const body = event.body ? JSON.parse(event.body) : {};

  if (route === '/health' && event.httpMethod === 'GET') {
    return jsonResponse(200, {
      status: 'ok',
      app: 'Fuji Japanese Academy API (Netlify)',
      googleConfigured: Boolean(process.env.VITE_GOOGLE_CLIENT_ID?.trim()),
      d1Configured: Boolean(getCloudflareD1Config()),
      kvConfigured: Boolean(getCloudflareKvConfig()),
    });
  }

  if (route === '/cloud/status' && event.httpMethod === 'GET') {
    const kv = Boolean(getCloudflareKvConfig());
    const d1 = Boolean(getCloudflareD1Config());
    return jsonResponse(200, {
      googleConfigured: Boolean(process.env.VITE_GOOGLE_CLIENT_ID?.trim()),
      cloudflareConfigured: kv || d1,
      kvConfigured: kv,
      d1Configured: d1,
    });
  }

  if (route === '/auth/google' && event.httpMethod === 'POST') {
    const credential = body?.credential as string | undefined;
    if (!credential) {
      return jsonResponse(400, { success: false, error: 'Missing Google credential token.' });
    }

    try {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      if (!verifyRes.ok) {
        return jsonResponse(401, { success: false, error: 'Invalid or expired Google token.' });
      }
      const payload = (await verifyRes.json()) as {
        sub?: string;
        email?: string;
        name?: string;
        picture?: string;
        aud?: string;
      };
      const expectedClientId = process.env.VITE_GOOGLE_CLIENT_ID?.trim();
      if (expectedClientId && payload.aud !== expectedClientId) {
        return jsonResponse(401, { success: false, error: 'Google Client ID mismatch.' });
      }
      if (!payload.sub || !payload.email) {
        return jsonResponse(400, { success: false, error: 'Incomplete Google user profile.' });
      }

      const user = {
        sub: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split('@')[0],
        picture: payload.picture,
      };

      if (getCloudflareD1Config()) {
        await queryCloudflareD1(
          `INSERT INTO users (google_sub, email, name, avatar_url, updated_at)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(google_sub) DO UPDATE SET
             email = excluded.email,
             name = excluded.name,
             avatar_url = excluded.avatar_url,
             updated_at = excluded.updated_at`,
          [user.sub, user.email, user.name, user.picture || '', new Date().toISOString()]
        ).catch(() => {});
      }

      return jsonResponse(200, { success: true, user });
    } catch {
      return jsonResponse(500, { success: false, error: 'Google authentication verification failed.' });
    }
  }

  if (route === '/cloud/load' && event.httpMethod === 'GET') {
    const userId = (event.queryStringParameters?.userId || '').trim();
    const kv = getCloudflareKvConfig();
    const d1 = getCloudflareD1Config();
    if (!kv && !d1) {
      return jsonResponse(200, { found: false, configured: false });
    }
    if (!userId) {
      return jsonResponse(400, { found: false, configured: true, error: 'userId is required.' });
    }

    try {
      if (d1) {
        const d1Res = await queryCloudflareD1(
          'SELECT payload_json FROM user_progress WHERE user_id = ? LIMIT 1',
          [userId]
        );
        const row = d1Res?.result?.[0]?.results?.[0];
        if (row?.payload_json) {
          return jsonResponse(200, {
            found: true,
            configured: true,
            source: 'd1',
            data: JSON.parse(row.payload_json),
          });
        }
      }

      if (kv) {
        const key = `fuji_user_${userId}`;
        const kvRes = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${kv.accountId}/storage/kv/namespaces/${kv.namespaceId}/values/${encodeURIComponent(key)}`,
          { headers: { Authorization: `Bearer ${kv.apiToken}` } }
        );
        if (kvRes.ok) {
          const data = await kvRes.json();
          return jsonResponse(200, { found: true, configured: true, source: 'kv', data });
        }
      }

      return jsonResponse(200, { found: false, configured: true });
    } catch {
      return jsonResponse(500, { found: false, configured: true, error: 'Cloudflare load error.' });
    }
  }

  if (route === '/cloud/sync' && event.httpMethod === 'POST') {
    const userId = body?.userId as string | undefined;
    const payload = body?.payload;
    const kv = getCloudflareKvConfig();
    const d1 = getCloudflareD1Config();
    if (!kv && !d1) {
      return jsonResponse(200, { synced: false, configured: false });
    }
    if (!userId || !payload) {
      return jsonResponse(400, { synced: false, configured: true, error: 'userId and payload are required.' });
    }

    try {
      const serialized = JSON.stringify(payload);
      const nowIso = new Date().toISOString();
      let d1Ok = false;
      let kvOk = false;

      if (d1) {
        const d1Res = await queryCloudflareD1(
          `INSERT INTO user_progress (user_id, payload_json, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             payload_json = excluded.payload_json,
             updated_at = excluded.updated_at`,
          [userId, serialized, nowIso]
        );
        d1Ok = Boolean(d1Res?.success);
      }

      if (kv) {
        const key = `fuji_user_${userId}`;
        const kvRes = await fetch(
          `https://api.cloudflare.com/client/v4/accounts/${kv.accountId}/storage/kv/namespaces/${kv.namespaceId}/values/${encodeURIComponent(key)}`,
          {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${kv.apiToken}`,
              'Content-Type': 'application/json',
            },
            body: serialized,
          }
        );
        kvOk = kvRes.ok;
      }

      return jsonResponse(d1Ok || kvOk ? 200 : 502, {
        synced: d1Ok || kvOk,
        configured: true,
        d1Synced: d1Ok,
        kvSynced: kvOk,
      });
    } catch {
      return jsonResponse(500, { synced: false, configured: true, error: 'Cloudflare sync error.' });
    }
  }

  if (route === '/tts' && event.httpMethod === 'POST') {
    return jsonResponse(200, {
      fallback: true,
      message: 'Using browser speech synthesis.',
    });
  }

  return jsonResponse(404, { error: `Unknown API route: ${route}` });
}
