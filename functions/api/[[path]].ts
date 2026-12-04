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
  requireRole,
} from '../_lib/auth';
import {
  hasEmailBeenSentToday,
  listAdminUsers,
  listOptedInReminderCandidates,
  loadUserProgress,
  recordEmailLog,
  saveUserProgress,
  unsubscribeUserByIdAndEmail,
  updateUserPreferences,
  upsertGoogleUser,
} from '../_lib/db';
import {
  buildStudyReminderEmail,
  extractDueCardsCount,
  getExamCountdownDays,
  sendEmail,
  signUnsubscribeToken,
  verifyUnsubscribeToken,
} from '../_lib/email';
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

  if (route === '/download' && request.method === 'GET') {
    const rawFile = url.searchParams.get('file');
    if (!rawFile || !rawFile.trim()) {
      return jsonResponse(request, env, { error: 'Missing file parameter.' }, 400);
    }

    let decoded: string;
    try {
      decoded = decodeURIComponent(rawFile.trim());
    } catch {
      return jsonResponse(request, env, { error: 'Invalid file parameter encoding.' }, 400);
    }

    // Strict path-traversal & scheme validation
    if (
      decoded.includes('\0') ||
      decoded.includes('\\') ||
      decoded.includes('..') ||
      /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(decoded) ||
      decoded.startsWith('//')
    ) {
      return jsonResponse(request, env, { error: 'Invalid file path.' }, 400);
    }

    let normalized = decoded.replace(/^\/+/, '');
    if (normalized.startsWith('downloads/')) {
      normalized = normalized.slice('downloads/'.length);
    }
    const segments = normalized.split('/').filter(Boolean);
    if (segments.length === 0 || segments.some((s) => s === '.' || s === '..')) {
      return jsonResponse(request, env, { error: 'Invalid file path.' }, 400);
    }

    const assetPath = `/downloads/${segments.map(encodeURIComponent).join('/')}`;
    if (!env.ASSETS || typeof env.ASSETS.fetch !== 'function') {
      return jsonResponse(request, env, { error: 'Static asset fetcher is unavailable.' }, 503);
    }

    try {
      const assetUrl = new URL(assetPath, url.origin);
      const assetRes = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: 'GET' }));
      if (!assetRes.ok) {
        return jsonResponse(request, env, { error: 'Requested file not found.' }, 404);
      }

      const fileName = segments[segments.length - 1].replace(/["\r\n]/g, '_');
      const lower = fileName.toLowerCase();
      const inferredType = lower.endsWith('.pdf')
        ? 'application/pdf'
        : lower.endsWith('.mp3')
        ? 'audio/mpeg'
        : lower.endsWith('.wav')
        ? 'audio/wav'
        : lower.endsWith('.m4a')
        ? 'audio/mp4'
        : lower.endsWith('.ogg')
        ? 'audio/ogg'
        : lower.endsWith('.png')
        ? 'image/png'
        : lower.endsWith('.jpg') || lower.endsWith('.jpeg')
        ? 'image/jpeg'
        : lower.endsWith('.webp')
        ? 'image/webp'
        : lower.endsWith('.zip')
        ? 'application/zip'
        : 'application/octet-stream';

      const headers = new Headers(assetRes.headers);
      if (!headers.get('Content-Type')) {
        headers.set('Content-Type', inferredType);
      }
      headers.set('Content-Disposition', `attachment; filename="${fileName}"`);
      headers.set('X-Content-Type-Options', 'nosniff');
      for (const [k, v] of Object.entries(buildCorsHeaders(request, env))) {
        headers.set(k, v);
      }

      return new Response(assetRes.body, {
        status: 200,
        headers,
      });
    } catch {
      return jsonResponse(request, env, { error: 'Failed to retrieve file.' }, 500);
    }
  }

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

    const parsedBody = await readJsonBodyWithLimit<{ credential?: string; targetLevel?: string }>(request, 65_536);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { success: false, error: parsedBody.error }, parsedBody.status);
    }

    const credential = parsedBody.data.credential;
    const requestedTargetLevel = parsedBody.data.targetLevel;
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
        targetLevel: requestedTargetLevel,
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
            targetLevel: dbUser.targetLevel,
            examDate: dbUser.examDate,
            reminderOptIn: dbUser.reminderOptIn,
            reminderTime: dbUser.reminderTime,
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

  // Update signed-in user study & email reminder preferences
  if (route === '/user/preferences' && request.method === 'POST') {
    const auth = await requireAuth(request, env);
    if (auth.response) return auth.response;

    const parsedBody = await readJsonBodyWithLimit<{
      targetLevel?: unknown;
      examDate?: unknown;
      reminderOptIn?: unknown;
      reminderTime?: unknown;
    }>(request, 16_384);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { success: false, error: parsedBody.error }, parsedBody.status);
    }

    try {
      const result = await updateUserPreferences(env.DB, auth.session.userId, {
        targetLevel: parsedBody.data.targetLevel,
        examDate: parsedBody.data.examDate,
        reminderOptIn: parsedBody.data.reminderOptIn,
        reminderTime: parsedBody.data.reminderTime,
      });

      if (!result.ok) {
        return jsonResponse(
          request,
          env,
          { success: false, error: result.error || 'Failed to update preferences.' },
          env.DB ? 400 : 503
        );
      }

      return jsonResponse(request, env, {
        success: true,
        preferences: result.preferences,
      });
    } catch {
      return jsonResponse(request, env, { success: false, error: 'Failed to save preferences.' }, 500);
    }
  }

  // Public one-click email unsubscribe endpoint (HMAC-SHA256 verified)
  if (route === '/reminders/unsubscribe' && request.method === 'GET') {
    const token = url.searchParams.get('token') || '';
    const verified = await verifyUnsubscribeToken(token, env);

    const renderHtml = (title: string, bodyText: string, ok: boolean) =>
      new Response(
        `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} — Fuji Japanese Academy</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #faf9f6; color: #1c1917; margin: 0; padding: 32px 16px; }
    .card { max-width: 480px; margin: 40px auto; background: #fff; border: 1px solid #e7e5e4; border-radius: 16px; padding: 28px; box-shadow: 0 4px 20px rgba(0,0,0,0.04); }
    .badge { display: inline-block; font-size: 12px; font-weight: 700; padding: 4px 10px; border-radius: 999px; margin-bottom: 12px; background: ${ok ? '#ecfdf5' : '#fef2f2'}; color: ${ok ? '#047857' : '#b91c1c'}; }
    h1 { font-size: 20px; margin: 0 0 10px; }
    p { font-size: 14px; line-height: 1.6; color: #57534e; margin: 0 0 20px; }
    a { display: inline-block; background: #312e81; color: #fff; text-decoration: none; font-size: 13px; font-weight: 600; padding: 10px 16px; border-radius: 10px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${ok ? 'Unsubscribed' : 'Invalid Link'}</div>
    <h1>${title}</h1>
    <p>${bodyText}</p>
    <a href="/">Return to Fuji Japanese Academy</a>
  </div>
</body>
</html>`,
        {
          status: ok ? 200 : 400,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        }
      );

    if (!verified) {
      return renderHtml(
        'Invalid or Expired Unsubscribe Link',
        'We could not verify this unsubscribe token. You can also manage your reminder preferences from your Fuji Japanese Academy Dashboard.',
        false
      );
    }

    await unsubscribeUserByIdAndEmail(env.DB, verified.userId, verified.email);
    return renderHtml(
      'You Have Been Unsubscribed',
      `Study reminder emails for ${verified.email} have been turned off. You can re-enable them anytime from your Dashboard.`,
      true
    );
  }

  // Super Admin: list registered Google-signed-in users from D1
  if (route === '/admin/users' && request.method === 'GET') {
    const auth = await requireRole(request, env, ['admin']);
    if (auth.response) return auth.response;

    try {
      const users = await listAdminUsers(env.DB);
      return jsonResponse(request, env, {
        configured: Boolean(env.DB),
        users,
      });
    } catch {
      return jsonResponse(request, env, { error: 'Failed to load users from D1.' }, 500);
    }
  }

  // Super Admin: send due study & exam reminders to opted-in D1 users (deduplicated via email_log)
  if (route === '/admin/send-reminders' && request.method === 'POST') {
    const auth = await requireRole(request, env, ['admin']);
    if (auth.response) return auth.response;

    if (!env.DB) {
      return jsonResponse(request, env, { error: 'D1 database is not configured.' }, 503);
    }

    try {
      const candidates = await listOptedInReminderCandidates(env.DB);
      const sentDate = new Date().toISOString().slice(0, 10);
      const appUrl = env.APP_URL?.trim() || url.origin;
      const providerConfigured = Boolean(
        env.RESEND_API_KEY?.trim() || (env.EMAIL_SEND && typeof env.EMAIL_SEND.send === 'function')
      );

      let sentCount = 0;
      let skippedCount = 0;
      let failedCount = 0;
      const results: Array<{
        userId: string;
        email: string;
        emailType: string;
        status: string;
        reason?: string;
      }> = [];

      for (const user of candidates) {
        const dueCardsCount = extractDueCardsCount(user.payloadJson, user.targetLevel);
        const daysUntilExam = getExamCountdownDays(user.examDate, sentDate);

        const token = await signUnsubscribeToken(user.id, user.email, env);
        const unsubscribeUrl = token
          ? `${appUrl.replace(/\/+$/, '')}/api/reminders/unsubscribe?token=${encodeURIComponent(token)}`
          : undefined;

        const emailContent = buildStudyReminderEmail({
          name: user.name,
          targetLevel: user.targetLevel,
          dueCardsCount,
          examDate: user.examDate,
          daysUntilExam,
          appUrl,
          unsubscribeUrl,
        });

        const alreadySent = await hasEmailBeenSentToday(
          env.DB,
          user.id,
          emailContent.emailType,
          sentDate
        );
        if (alreadySent) {
          skippedCount += 1;
          results.push({
            userId: user.id,
            email: user.email,
            emailType: emailContent.emailType,
            status: 'skipped_already_sent',
          });
          continue;
        }

        const sendRes = await sendEmail(env, {
          to: user.email,
          subject: emailContent.subject,
          html: emailContent.html,
          text: emailContent.text,
          unsubscribeUrl,
        });

        if (sendRes.sent) {
          sentCount += 1;
          await recordEmailLog(env.DB, {
            userId: user.id,
            email: user.email,
            emailType: emailContent.emailType,
            sentDate,
            status: 'sent',
            providerId: sendRes.providerId,
          });
          results.push({
            userId: user.id,
            email: user.email,
            emailType: emailContent.emailType,
            status: 'sent',
          });
        } else {
          const logStatus =
            sendRes.reason === 'Email provider not configured' ? 'skipped_unconfigured' : 'failed';
          if (logStatus === 'skipped_unconfigured') {
            skippedCount += 1;
          } else {
            failedCount += 1;
          }
          await recordEmailLog(env.DB, {
            userId: user.id,
            email: user.email,
            emailType: emailContent.emailType,
            sentDate,
            status: logStatus,
            errorMessage: sendRes.error || sendRes.reason,
          });
          results.push({
            userId: user.id,
            email: user.email,
            emailType: emailContent.emailType,
            status: logStatus,
            reason: sendRes.reason || sendRes.error,
          });
        }
      }

      return jsonResponse(request, env, {
        success: true,
        sentDate,
        providerConfigured,
        totalEligible: candidates.length,
        sentCount,
        skippedCount,
        failedCount,
        results,
      });
    } catch {
      return jsonResponse(request, env, { error: 'Failed to process study reminders.' }, 500);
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

  // Japanese Text-to-Speech: Google Cloud Chirp 3 HD (with zero-key MP3 fallback when GOOGLE_TTS_API_KEY is unset)
  if (route === '/tts' && request.method === 'POST') {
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
    const apiKey = env.GOOGLE_TTS_API_KEY?.trim();

    if (apiKey) {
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

        if (ttsResponse.ok) {
          const data = (await ttsResponse.json()) as { audioContent?: string };
          if (data.audioContent) {
            const audioBytes = decodeBase64ToBytes(data.audioContent);
            return new Response(audioBytes, {
              status: 200,
              headers: {
                'Content-Type': 'audio/mpeg',
                'Cache-Control': 'public, max-age=86400',
              },
            });
          }
        }
      } catch {
        // Fall through to zero-key fallback below
      }
    }

    // Zero-key native Japanese MP3 fallback (up to 200 chars per request)
    try {
      const clipped = cleanText.slice(0, 200);
      const fallbackUrl = `https://translate.google.com/translate_tts?ie=UTF-8&tl=ja&client=tw-ob&q=${encodeURIComponent(clipped)}`;
      const fallbackRes = await fetch(fallbackUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(10_000),
      });
      if (fallbackRes.ok) {
        const audioBuffer = await fallbackRes.arrayBuffer();
        if (audioBuffer.byteLength > 0) {
          return new Response(audioBuffer, {
            status: 200,
            headers: {
              'Content-Type': 'audio/mpeg',
              'Cache-Control': 'public, max-age=86400',
            },
          });
        }
      }
    } catch {
      // Fall through to 503
    }

    return jsonResponse(
      request,
      env,
      { fallback: true, error: 'TTS service temporarily unavailable.' },
      503
    );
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
