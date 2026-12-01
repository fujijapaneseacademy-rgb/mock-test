/**
 * Cloudflare Pages Function handling all /api/* routes natively on Cloudflare's edge:
 * - GET  /api/health
 * - GET  /api/cloud/status
 * - GET  /api/cloud/load (authenticated, session-scoped)
 * - POST /api/cloud/sync (authenticated, session-scoped)
 * - POST /api/auth/google
 * - GET  /api/auth/me
 * - POST /api/auth/logout
 * - POST /api/tts
 */

import {
  Env,
  checkRateLimit,
  getClientIp,
  handleCorsPreflight,
  jsonResponse,
} from '../_lib/security';
import {
  createSessionCookieHeader,
  handleAuthLogout,
  handleAuthMe,
  requireAuth,
} from '../_lib/auth';
import { loadUserProgress, saveUserProgress, upsertGoogleUser } from '../_lib/db';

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
    return jsonResponse(request, env, {
      status: 'ok',
      app: 'Fuji Japanese Academy API (Cloudflare Pages)',
      googleConfigured: Boolean((env.GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID)?.trim()),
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

    let body: { credential?: string } = {};
    try {
      body = (await request.json()) as { credential?: string };
    } catch {
      return jsonResponse(request, env, { success: false, error: 'Invalid JSON body.' }, 400);
    }

    const credential = body.credential;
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

    let body: { payload?: unknown } = {};
    try {
      body = (await request.json()) as { payload?: unknown };
    } catch {
      return jsonResponse(request, env, { synced: false, configured: true, error: 'Invalid JSON body.' }, 400);
    }

    if (!body.payload) {
      return jsonResponse(
        request,
        env,
        { synced: false, configured: true, error: 'payload is required.' },
        400
      );
    }

    try {
      const serialized = JSON.stringify(body.payload);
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

  if (route === '/tts' && request.method === 'POST') {
    return jsonResponse(request, env, {
      fallback: true,
      message: 'Using browser speech synthesis.',
    });
  }

  // Edge read endpoints for Autonomous JLPT Research & Intelligence Engine (backed by Workers KV snapshot)
  if (route.startsWith('/intelligence/') && request.method === 'GET') {
    let state: Record<string, any> = {};
    if (env.KV) {
      try {
        const raw = await env.KV.get('fuji_intelligence_state_v1');
        if (raw) state = JSON.parse(raw);
      } catch {
        // fallback to empty state
      }
    }

    const qb = Array.isArray(state.question_bank) ? state.question_bank : [];
    const docs = Array.isArray(state.research_documents) ? state.research_documents : [];
    const jobs = Array.isArray(state.research_jobs) ? state.research_jobs : [];
    const sources = Array.isArray(state.research_sources) ? state.research_sources : [];
    const findings = Array.isArray(state.research_findings) ? state.research_findings : [];

    if (route === '/intelligence/overview') {
      return jsonResponse(request, env, {
        supabaseConfigured: false,
        cloudflareD1Configured: Boolean(env.DB),
        cloudflareKvConfigured: Boolean(env.KV),
        activeStorageBackend: env.DB && env.KV ? 'cloudflare-d1+kv' : env.KV ? 'cloudflare-kv' : 'none',
        scheduler: state.scheduler_config || { paused: false },
        kpis: {
          sourcesMonitored: sources.filter((x: any) => x.isActive).length,
          documentsDiscovered: docs.length,
          documentsProcessed: docs.filter((d: any) => d.processingStatus === 'processed').length,
          researchFindings: findings.length,
          questionsDrafted: qb.length,
          questionsValidated: qb.filter((q: any) => q.validationStatus === 'passed').length,
          questionsApproved: qb.filter((q: any) => q.approvalStatus === 'approved').length,
          questionsRejected: qb.filter((q: any) => q.approvalStatus === 'rejected').length,
          pendingTeacherReviews: qb.filter((q: any) => q.approvalStatus === 'pending_review' || q.approvalStatus === 'ai_generated').length,
          publishedVersions: Array.isArray(state.publishing_events) ? state.publishing_events.length : 0,
        },
        recentJobs: jobs.slice(0, 20),
        recentFindings: findings.slice(0, 30),
        topicIntelligence: Array.isArray(state.jlpt_topic_intelligence) ? state.jlpt_topic_intelligence.slice(0, 40) : [],
        blueprints: Array.isArray(state.jlpt_question_blueprints) ? state.jlpt_question_blueprints : [],
      });
    }

    if (route === '/intelligence/libraries') {
      return jsonResponse(request, env, {
        vocabulary: state.vocabulary_library || [],
        grammar: state.grammar_library || [],
        kanji: state.kanji_library || [],
        reading: state.reading_library || [],
        listening: state.listening_library || [],
      });
    }

    if (route === '/intelligence/student/entitled-questions') {
      const tier = url.searchParams.get('tier') || 'free';
      const questions =
        tier === 'free'
          ? []
          : qb.filter(
              (q: any) =>
                q.approvalStatus === 'approved' && (tier === 'premium' || q.membershipTier !== 'premium')
            );
      return jsonResponse(request, env, { tier, questions, freeTemplates: state.exam_templates || [] });
    }

    if (route === '/intelligence/review-queue') {
      return jsonResponse(request, env, {
        pendingQuestions: qb.filter((q: any) => q.approvalStatus === 'pending_review' || q.approvalStatus === 'ai_generated'),
        queue: state.question_review_queue || [],
        validations: state.question_validations || [],
        approvals: (state.teacher_approvals || []).slice(0, 50),
      });
    }

    if (route === '/intelligence/sources') {
      return jsonResponse(request, env, { sources, permissions: state.source_permissions || [] });
    }

    if (route === '/intelligence/documents') {
      return jsonResponse(request, env, { documents: docs, versions: state.research_document_versions || [], extractedContent: [] });
    }

    if (route === '/intelligence/question-bank/all') {
      return jsonResponse(request, env, {
        questions: qb,
        validations: state.question_validations || [],
        publishingEvents: state.publishing_events || [],
        versions: state.question_versions || [],
      });
    }

    if (route === '/intelligence/competitors') {
      return jsonResponse(request, env, {
        profiles: state.competitor_profiles || [],
        observations: state.competitor_observations || [],
        reports: state.competitor_reports || [],
      });
    }

    if (route === '/intelligence/usage-and-logs') {
      return jsonResponse(request, env, {
        monthlySpend: { totalCostUsd: 0, totalCalls: 0, totalInputTokens: 0, totalOutputTokens: 0 },
        monthlyBudgetUsd: state.scheduler_config?.monthlyBudgetUsd ?? 25,
        aiUsageLogs: (state.ai_usage_logs || []).slice(0, 100),
        auditLogs: (state.research_audit_logs || []).slice(0, 100),
      });
    }
  }

  return jsonResponse(request, env, { error: `Unknown API route: ${route}` }, 404);
};
