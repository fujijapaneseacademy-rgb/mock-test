/**
 * Cloudflare Pages Function handling all /api/* routes natively on Cloudflare's edge:
 * - GET  /api/health
 * - GET  /api/cloud/status
 * - GET  /api/cloud/load (authenticated, session-scoped)
 * - POST /api/cloud/sync (authenticated, session-scoped)
 * - POST /api/auth/google
 * - GET  /api/auth/me
 * - POST /api/auth/logout
 * - POST /api/verify-turnstile
 * - POST /api/tts
 * - POST /api/cashfree/create-order (authenticated)
 * - POST /api/cashfree/verify (authenticated)
 * - POST /api/cashfree/webhook (HMAC-SHA256 verified)
 * - POST /api/ai/* (7 Gemini AI endpoints, rate-limited)
 * - GET/POST/PATCH /api/intelligence/* (role-protected mutations + KV/D1 state)
 */

import {
  buildCorsHeaders,
  checkRateLimit,
  Env,
  getClientIp,
  handleCorsPreflight,
  jsonResponse,
  readJsonBodyWithLimit,
  verifyTurnstileToken,
} from '../_lib/security';
import {
  createSessionCookieHeader,
  handleAuthLogout,
  handleAuthMe,
  requireAuth,
} from '../_lib/auth';
import { loadUserProgress, saveUserProgress, upsertGoogleUser } from '../_lib/db';
import {
  handleCashfreeCreateOrder,
  handleCashfreeVerify,
  handleCashfreeWebhook,
} from '../_lib/cashfree';
import { handleAiRoute } from '../_lib/ai';
import { handleIntelligenceRoute } from '../_lib/intelligence';

const TTS_VOICE_MAP: Record<string, string> = {
  narrator: 'ja-JP-Chirp3-HD-Leda',
  female: 'ja-JP-Chirp3-HD-Aoede',
  male: 'ja-JP-Chirp3-HD-Charon',
  male2: 'ja-JP-Chirp3-HD-Fenrir',
};

function decodeBase64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export const onRequest = async (context: {
  request: Request;
  env: Env;
  params: { path?: string[] | string };
}): Promise<Response> => {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return handleCorsPreflight(request, env);
  }

  const url = new URL(request.url);
  const route = url.pathname.replace(/^\/api/, '');

  if (route === '/health' && request.method === 'GET') {
    const cfAppId = (env.CASHFREE_APP_ID || env.VITE_CASHFREE_APP_ID)?.trim();
    return jsonResponse(request, env, {
      status: 'ok',
      app: 'Fuji Japanese Academy API (Cloudflare Pages)',
      googleConfigured: Boolean((env.GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID)?.trim()),
      geminiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      ttsConfigured: Boolean(env.GOOGLE_TTS_API_KEY?.trim()),
      turnstileConfigured: Boolean(env.TURNSTILE_SECRET_KEY?.trim()),
      cashfreeConfigured: Boolean(cfAppId && env.CASHFREE_SECRET_KEY?.trim()),
      cashfreeMode: env.CASHFREE_ENV?.trim() || 'sandbox',
      d1Configured: Boolean(env.DB),
      kvConfigured: Boolean(env.KV),
    });
  }

  if (route === '/cloud/status' && request.method === 'GET') {
    return jsonResponse(request, env, {
      googleConfigured: Boolean((env.GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID)?.trim()),
      cloudflareConfigured: Boolean(env.DB || env.KV),
      d1Configured: Boolean(env.DB),
      kvConfigured: Boolean(env.KV),
    });
  }

  if (route === '/auth/me' && request.method === 'GET') {
    return handleAuthMe(request, env);
  }

  if (route === '/auth/logout' && request.method === 'POST') {
    return handleAuthLogout(request, env);
  }

  if (route === '/auth/google' && request.method === 'POST') {
    const ip = getClientIp(request);
    const rate = await checkRateLimit(env, `auth_google:${ip}`, 30, 60);
    if (!rate.allowed) {
      return jsonResponse(request, env, { success: false, error: 'Too many login attempts.' }, 429);
    }

    const parsedBody = await readJsonBodyWithLimit<{ credential?: string }>(request, 65_536);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { success: false, error: parsedBody.error }, parsedBody.status);
    }

    const credential = parsedBody.data.credential;
    if (!credential) {
      return jsonResponse(request, env, { success: false, error: 'Missing Google credential token.' }, 400);
    }

    try {
      const verifyRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
      );
      if (!verifyRes.ok) {
        return jsonResponse(request, env, { success: false, error: 'Invalid or expired Google token.' }, 401);
      }

      const payload = (await verifyRes.json()) as {
        sub?: string;
        email?: string;
        email_verified?: boolean | string;
        name?: string;
        picture?: string;
        aud?: string;
      };

      const expectedClientId = (env.GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID)?.trim();
      if (expectedClientId && payload.aud !== expectedClientId) {
        return jsonResponse(request, env, { success: false, error: 'Google Client ID mismatch.' }, 401);
      }

      if (!payload.sub || !payload.email) {
        return jsonResponse(request, env, { success: false, error: 'Incomplete Google user profile.' }, 400);
      }

      if (payload.email_verified !== true && payload.email_verified !== 'true') {
        return jsonResponse(request, env, { success: false, error: 'Google email is not verified.' }, 401);
      }

      const dbUser = await upsertGoogleUser(env.DB, {
        googleSub: payload.sub,
        email: payload.email,
        name: payload.name || payload.email.split('@')[0],
        avatarUrl: payload.picture,
      });

      const cookieHeader = await createSessionCookieHeader(
        {
          userId: dbUser.id,
          googleSub: dbUser.googleSub,
          email: dbUser.email,
          name: dbUser.name,
          avatarUrl: dbUser.avatarUrl,
          role: dbUser.role,
        },
        env,
        request.url
      );

      if (!cookieHeader) {
        return jsonResponse(
          request,
          env,
          { success: false, error: 'Server session secret is not configured.' },
          500
        );
      }

      return jsonResponse(
        request,
        env,
        {
          success: true,
          user: {
            sub: dbUser.googleSub,
            email: dbUser.email,
            name: dbUser.name,
            picture: dbUser.avatarUrl || undefined,
            role: dbUser.role,
          },
        },
        200,
        { 'Set-Cookie': cookieHeader }
      );
    } catch {
      return jsonResponse(
        request,
        env,
        { success: false, error: 'Google authentication verification failed.' },
        500
      );
    }
  }

  if (route === '/cloud/load' && request.method === 'GET') {
    const auth = await requireAuth(request, env);
    if (auth.response) return auth.response;

    if (!env.DB && !env.KV) {
      return jsonResponse(request, env, { found: false, configured: false });
    }

    try {
      const result = await loadUserProgress(env.DB, env.KV, auth.session.userId);
      if (result.found) {
        return jsonResponse(request, env, {
          found: true,
          configured: true,
          source: result.source,
          data: result.data,
        });
      }
      return jsonResponse(request, env, { found: false, configured: true });
    } catch {
      return jsonResponse(request, env, { found: false, configured: true, error: 'Cloudflare load error.' }, 500);
    }
  }

  if (route === '/cloud/sync' && request.method === 'POST') {
    const auth = await requireAuth(request, env);
    if (auth.response) return auth.response;

    if (!env.DB && !env.KV) {
      return jsonResponse(request, env, { synced: false, configured: false });
    }

    const parsedBody = await readJsonBodyWithLimit<{ payload?: unknown }>(request, 1_048_576);
    if (!parsedBody.ok) {
      return jsonResponse(
        request,
        env,
        { synced: false, configured: true, error: parsedBody.error },
        parsedBody.status
      );
    }

    if (!parsedBody.data.payload) {
      return jsonResponse(
        request,
        env,
        { synced: false, configured: true, error: 'payload is required.' },
        400
      );
    }

    try {
      const serialized = JSON.stringify(parsedBody.data.payload);
      const { d1Synced, kvSynced } = await saveUserProgress(
        env.DB,
        env.KV,
        auth.session.userId,
        serialized
      );

      return jsonResponse(
        request,
        env,
        { synced: d1Synced || kvSynced, configured: true, d1Synced, kvSynced },
        d1Synced || kvSynced ? 200 : 502
      );
    } catch {
      return jsonResponse(request, env, { synced: false, configured: true, error: 'Cloudflare sync error.' }, 500);
    }
  }

  // Turnstile verification (fails closed with 503 in production when TURNSTILE_SECRET_KEY is unset)
  if (route === '/verify-turnstile' && request.method === 'POST') {
    const parsedBody = await readJsonBodyWithLimit<{ token?: string }>(request, 16_384);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { success: false, error: parsedBody.error }, parsedBody.status);
    }

    const result = await verifyTurnstileToken(
      parsedBody.data.token,
      getClientIp(request),
      env,
      request
    );

    if (!result.success) {
      return jsonResponse(
        request,
        env,
        { success: false, error: result.error || 'Turnstile verification failed.' },
        result.status || 400
      );
    }

    return jsonResponse(request, env, {
      success: true,
      ...(result.devBypass
        ? { devBypass: true, message: 'TURNSTILE_SECRET_KEY not set; local dev bypass active.' }
        : {}),
    });
  }

  // Google Cloud Text-to-Speech Chirp 3 HD REST API
  if (route === '/tts' && request.method === 'POST') {
    const apiKey = env.GOOGLE_TTS_API_KEY?.trim();
    if (!apiKey) {
      return jsonResponse(
        request,
        env,
        {
          fallback: true,
          error: 'GOOGLE_TTS_API_KEY is not configured on the server.',
        },
        503
      );
    }

    const parsedBody = await readJsonBodyWithLimit<{
      text?: string;
      speed?: number;
      speaker?: string;
    }>(request, 32_768);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }

    const { text, speed = 1.0, speaker = 'narrator' } = parsedBody.data;
    if (!text || typeof text !== 'string' || !text.trim()) {
      return jsonResponse(request, env, { error: 'Text is required for TTS synthesis.' }, 400);
    }

    const voiceName = TTS_VOICE_MAP[speaker] || TTS_VOICE_MAP.narrator;
    const clampedSpeed = Math.min(2.0, Math.max(0.5, Number(speed) || 1.0));
    const cleanText = text.trim();

    try {
      const ttsResponse = await fetch(
        `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: { text: cleanText },
            voice: {
              languageCode: 'ja-JP',
              name: voiceName,
            },
            audioConfig: {
              audioEncoding: 'MP3',
              speakingRate: clampedSpeed,
            },
          }),
          signal: AbortSignal.timeout(15_000),
        }
      );

      if (!ttsResponse.ok) {
        return jsonResponse(request, env, { error: 'Google Cloud TTS synthesis failed.' }, 502);
      }

      const data = (await ttsResponse.json()) as { audioContent?: string };
      if (!data.audioContent) {
        return jsonResponse(request, env, { error: 'No audioContent returned from Google Cloud TTS.' }, 502);
      }

      const audioBytes = decodeBase64ToBytes(data.audioContent);
      return new Response(audioBytes, {
        status: 200,
        headers: {
          'Content-Type': 'audio/mpeg',
          'Cache-Control': 'public, max-age=86400',
          ...buildCorsHeaders(request, env),
        },
      });
    } catch {
      return jsonResponse(request, env, { error: 'Internal TTS error.' }, 502);
    }
  }

  // Cashfree payment endpoints
  if (route === '/cashfree/create-order' && request.method === 'POST') {
    return handleCashfreeCreateOrder(request, env);
  }
  if (route === '/cashfree/verify' && request.method === 'POST') {
    return handleCashfreeVerify(request, env);
  }
  if (route === '/cashfree/webhook' && request.method === 'POST') {
    return handleCashfreeWebhook(request, env);
  }

  // AI endpoints
  const aiResponse = await handleAiRoute(request, env, route);
  if (aiResponse) return aiResponse;

  // Intelligence Engine endpoints
  const intelligenceResponse = await handleIntelligenceRoute(request, env, route);
  if (intelligenceResponse) return intelligenceResponse;

  return jsonResponse(request, env, { error: `Unknown API route: ${route}` }, 404);
};
