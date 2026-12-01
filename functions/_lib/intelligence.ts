import { requireAuth, requireRole } from './auth';
import { Env, jsonResponse, readJsonBodyWithLimit } from './security';

const INTELLIGENCE_KV_KEY = 'fuji_intelligence_state_v1';

interface IntelligenceState {
  research_sources: any[];
  source_permissions: any[];
  research_documents: any[];
  research_document_versions: any[];
  extracted_content: any[];
  research_findings: any[];
  jlpt_topic_intelligence: any[];
  jlpt_question_blueprints: any[];
  question_bank: any[];
  question_validations: any[];
  question_review_queue: any[];
  teacher_approvals: any[];
  question_versions: any[];
  publishing_events: any[];
  vocabulary_library: any[];
  grammar_library: any[];
  kanji_library: any[];
  reading_library: any[];
  listening_library: any[];
  membership_entitlements: Record<string, any>;
  exam_templates: any[];
  competitor_profiles: any[];
  competitor_observations: any[];
  competitor_reports: any[];
  research_jobs: any[];
  scheduler_config: {
    paused: boolean;
    monthlyBudgetUsd: number;
    dailyFrequency?: string;
    weeklyFrequency?: string;
  };
  ai_usage_logs: any[];
  research_audit_logs: any[];
  student_learning_progress: any[];
}

function defaultIntelligenceState(): IntelligenceState {
  return {
    research_sources: [],
    source_permissions: [],
    research_documents: [],
    research_document_versions: [],
    extracted_content: [],
    research_findings: [],
    jlpt_topic_intelligence: [],
    jlpt_question_blueprints: [],
    question_bank: [],
    question_validations: [],
    question_review_queue: [],
    teacher_approvals: [],
    question_versions: [],
    publishing_events: [],
    vocabulary_library: [],
    grammar_library: [],
    kanji_library: [],
    reading_library: [],
    listening_library: [],
    membership_entitlements: {
      free: {
        tier: 'free',
        allowsAiDiagnostics: false,
        allowsWeaknessRevision: false,
        maxPublishedQuestions: 0,
      },
      pro: {
        tier: 'pro',
        allowsAiDiagnostics: true,
        allowsWeaknessRevision: true,
        maxPublishedQuestions: 500,
      },
      premium: {
        tier: 'premium',
        allowsAiDiagnostics: true,
        allowsWeaknessRevision: true,
        maxPublishedQuestions: -1,
      },
    },
    exam_templates: [],
    competitor_profiles: [],
    competitor_observations: [],
    competitor_reports: [],
    research_jobs: [],
    scheduler_config: {
      paused: false,
      monthlyBudgetUsd: 25,
    },
    ai_usage_logs: [],
    research_audit_logs: [],
    student_learning_progress: [],
  };
}

async function loadIntelligenceState(env: Env): Promise<IntelligenceState> {
  const base = defaultIntelligenceState();
  if (!env.KV) return base;
  try {
    const raw = await env.KV.get(INTELLIGENCE_KV_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<IntelligenceState>;
    return {
      ...base,
      ...parsed,
      membership_entitlements: {
        ...base.membership_entitlements,
        ...(parsed.membership_entitlements || {}),
      },
      scheduler_config: {
        ...base.scheduler_config,
        ...(parsed.scheduler_config || {}),
      },
    };
  } catch {
    return base;
  }
}

async function saveIntelligenceState(env: Env, state: IntelligenceState): Promise<boolean> {
  if (!env.KV) return false;
  try {
    await env.KV.put(INTELLIGENCE_KV_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

async function appendAuditLog(
  env: Env,
  state: IntelligenceState,
  entry: {
    actorUserId?: string;
    actor: string;
    role: string;
    action: string;
    entityType: string;
    entityId?: string;
    details: string;
    status?: 'success' | 'info' | 'warning' | 'error';
  }
): Promise<void> {
  const nowIso = new Date().toISOString();
  state.research_audit_logs.unshift({
    id: crypto.randomUUID(),
    actor: entry.actor,
    role: entry.role,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    details: entry.details,
    status: entry.status || 'success',
    createdAt: nowIso,
  });
  if (state.research_audit_logs.length > 500) {
    state.research_audit_logs = state.research_audit_logs.slice(0, 500);
  }

  if (env.DB) {
    try {
      await env.DB.prepare(
        `INSERT INTO audit_logs (id, actor_user_id, actor_role, action, target_type, target_id, metadata_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
        .bind(
          crypto.randomUUID(),
          entry.actorUserId || null,
          entry.role,
          entry.action,
          entry.entityType,
          entry.entityId || null,
          JSON.stringify({ details: entry.details, status: entry.status || 'success' }),
          nowIso
        )
        .run();
    } catch {
      // Non-fatal
    }
  }
}

function normalizeSourceUrl(raw: string): string {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    parsed.protocol = parsed.protocol.toLowerCase();
    parsed.hostname = parsed.hostname.toLowerCase();
    parsed.hash = '';
    if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
      parsed.pathname = parsed.pathname.slice(0, -1);
    }
    return parsed.toString();
  } catch {
    return trimmed.toLowerCase();
  }
}

function isPermittedExternalUrl(rawUrl: string): { allowed: boolean; hostname?: string; reason?: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { allowed: false, reason: 'Only HTTP/HTTPS URLs are permitted.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      host.startsWith('169.254.')
    ) {
      return { allowed: false, reason: 'Private or loopback network URLs are blocked.' };
    }
    return { allowed: true, hostname: host };
  } catch {
    return { allowed: false, reason: 'Invalid URL.' };
  }
}

export async function handleIntelligenceRoute(
  request: Request,
  env: Env,
  route: string
): Promise<Response | null> {
  if (!route.startsWith('/intelligence/')) {
    return null;
  }

  const url = new URL(request.url);
  const method = request.method;

  // --- READ ENDPOINTS ---
  if (method === 'GET') {
    const state = await loadIntelligenceState(env);
    const qb = state.question_bank;
    const docs = state.research_documents;
    const jobs = state.research_jobs;
    const sources = state.research_sources;
    const findings = state.research_findings;

    if (route === '/intelligence/overview') {
      const lastCompleted = jobs.find((j: any) => j.status === 'completed') || null;
      return jsonResponse(request, env, {
        supabaseConfigured: false,
        cloudflareD1Configured: Boolean(env.DB),
        cloudflareKvConfigured: Boolean(env.KV),
        activeStorageBackend:
          env.DB && env.KV ? 'cloudflare-d1+kv' : env.KV ? 'cloudflare-kv' : 'none',
        scheduler: state.scheduler_config,
        kpis: {
          sourcesMonitored: sources.filter((x: any) => x.isActive).length,
          documentsDiscovered: docs.length,
          documentsProcessed: docs.filter((d: any) => d.processingStatus === 'processed').length,
          researchFindings: findings.length,
          questionsDrafted: qb.length,
          questionsValidated: qb.filter((q: any) => q.validationStatus === 'passed').length,
          questionsApproved: qb.filter((q: any) => q.approvalStatus === 'approved').length,
          questionsRejected: qb.filter((q: any) => q.approvalStatus === 'rejected').length,
          pendingTeacherReviews: qb.filter(
            (q: any) => q.approvalStatus === 'pending_review' || q.approvalStatus === 'ai_generated'
          ).length,
          publishedVersions: state.publishing_events.length,
          vocabularyCount: state.vocabulary_library.length,
          grammarCount: state.grammar_library.length,
          kanjiCount: state.kanji_library.length,
          lastSuccessfulRunAt: lastCompleted?.completedAt || null,
        },
        recentJobs: jobs.slice(0, 20),
        recentFindings: findings.slice(0, 30),
        topicIntelligence: state.jlpt_topic_intelligence.slice(0, 40),
        blueprints: state.jlpt_question_blueprints,
      });
    }

    if (route === '/intelligence/sources') {
      return jsonResponse(request, env, {
        sources,
        permissions: state.source_permissions,
      });
    }

    if (route === '/intelligence/jobs') {
      return jsonResponse(request, env, { jobs });
    }

    if (route === '/intelligence/scheduler') {
      return jsonResponse(request, env, { scheduler: state.scheduler_config });
    }

    if (route === '/intelligence/documents') {
      return jsonResponse(request, env, {
        documents: docs,
        versions: state.research_document_versions,
        extractedContent: state.extracted_content.slice(0, 100),
      });
    }

    if (route === '/intelligence/libraries') {
      return jsonResponse(request, env, {
        vocabulary: state.vocabulary_library,
        grammar: state.grammar_library,
        kanji: state.kanji_library,
        reading: state.reading_library,
        listening: state.listening_library,
      });
    }

    if (route === '/intelligence/review-queue') {
      return jsonResponse(request, env, {
        pendingQuestions: qb.filter(
          (q: any) => q.approvalStatus === 'pending_review' || q.approvalStatus === 'ai_generated'
        ),
        queue: state.question_review_queue,
        validations: state.question_validations,
        approvals: state.teacher_approvals.slice(0, 50),
      });
    }

    if (route === '/intelligence/question-bank/all') {
      return jsonResponse(request, env, {
        questions: qb,
        validations: state.question_validations,
        publishingEvents: state.publishing_events,
        versions: state.question_versions,
      });
    }

    if (route === '/intelligence/student/entitled-questions') {
      const tier = url.searchParams.get('tier') || 'free';
      const level = url.searchParams.get('level');
      const category = url.searchParams.get('category');
      const questions =
        tier === 'free'
          ? []
          : qb.filter((q: any) => {
              if (q.approvalStatus !== 'approved') return false;
              if (tier !== 'premium' && q.membershipTier === 'premium') return false;
              if (level && q.jlptLevel !== level && q.level !== level) return false;
              if (category && q.category !== category) return false;
              return true;
            });
      const entitlement =
        state.membership_entitlements[tier] || state.membership_entitlements.free;
      return jsonResponse(request, env, {
        tier,
        entitlement,
        questions,
        freeTemplates: state.exam_templates,
      });
    }

    if (route === '/intelligence/entitlements') {
      return jsonResponse(request, env, {
        entitlements: state.membership_entitlements,
      });
    }

    if (route === '/intelligence/competitors') {
      return jsonResponse(request, env, {
        profiles: state.competitor_profiles,
        observations: state.competitor_observations,
        reports: state.competitor_reports,
      });
    }

    if (route === '/intelligence/usage-and-logs') {
      return jsonResponse(request, env, {
        monthlySpend: {
          totalCostUsd: 0,
          totalCalls: state.ai_usage_logs.length,
          totalInputTokens: 0,
          totalOutputTokens: 0,
        },
        monthlyBudgetUsd: state.scheduler_config.monthlyBudgetUsd ?? 25,
        aiUsageLogs: state.ai_usage_logs.slice(0, 100),
        auditLogs: state.research_audit_logs.slice(0, 100),
      });
    }

    return null;
  }

  // --- MUTATION ENDPOINTS ---

  // POST /api/intelligence/sources (admin only)
  if (route === '/intelligence/sources' && method === 'POST') {
    const auth = await requireRole(request, env, ['admin']);
    if (auth.response) return auth.response;

    const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }

    const {
      sourceName,
      url: sourceUrl,
      sourceCategory = 'open_corpus',
      copyrightLicense = 'CC-BY-4.0',
      monitoringFrequency = 'weekly',
    } = parsedBody.data;

    if (!sourceName || !sourceUrl) {
      return jsonResponse(request, env, { error: 'sourceName and url are required' }, 400);
    }

    const rawUrl = String(sourceUrl).trim();
    const urlCheck = isPermittedExternalUrl(rawUrl);
    if (!urlCheck.allowed || !urlCheck.hostname) {
      return jsonResponse(request, env, { error: urlCheck.reason || 'Invalid URL' }, 400);
    }

    const state = await loadIntelligenceState(env);
    const normalizedIncoming = normalizeSourceUrl(rawUrl);
    const existingSource = state.research_sources.find(
      (s: any) =>
        normalizeSourceUrl(String(s.url || '')) === normalizedIncoming ||
        String(s.url || '').trim().toLowerCase() === rawUrl.toLowerCase()
    );

    if (existingSource) {
      return jsonResponse(
        request,
        env,
        {
          error: `Source URL is already registered under "${existingSource.sourceName}" (${existingSource.id})`,
          existingSourceId: existingSource.id,
        },
        409
      );
    }

    const nowIso = new Date().toISOString();
    const newSource = {
      id: `src-${crypto.randomUUID().slice(0, 8)}`,
      sourceName: String(sourceName).trim(),
      url: rawUrl,
      allowedDomain: urlCheck.hostname,
      sourceCategory,
      permissionStatus: 'permitted',
      copyrightLicense,
      allowedUsage: 'pattern_and_extraction',
      lastCheckedAt: null,
      lastModifiedAt: null,
      reliabilityScore: 0.9,
      monitoringFrequency,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    state.research_sources.unshift(newSource);
    await appendAuditLog(env, state, {
      actorUserId: auth.session.userId,
      actor: auth.session.email,
      role: auth.session.role,
      action: 'Added Permitted Source',
      entityType: 'research_source',
      entityId: newSource.id,
      details: `${newSource.sourceName} (${urlCheck.hostname})`,
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, { success: true, source: newSource });
  }

  // PATCH /api/intelligence/sources/:id/toggle (admin only)
  const toggleMatch = route.match(/^\/intelligence\/sources\/([^/]+)\/toggle$/);
  if (toggleMatch && method === 'PATCH') {
    const auth = await requireRole(request, env, ['admin']);
    if (auth.response) return auth.response;

    const sourceId = decodeURIComponent(toggleMatch[1]);
    const state = await loadIntelligenceState(env);
    const src = state.research_sources.find((x: any) => x.id === sourceId);
    if (!src) {
      return jsonResponse(request, env, { error: 'Source not found' }, 404);
    }

    src.isActive = !src.isActive;
    src.updatedAt = new Date().toISOString();
    await appendAuditLog(env, state, {
      actorUserId: auth.session.userId,
      actor: auth.session.email,
      role: auth.session.role,
      action: src.isActive ? 'Enabled Source' : 'Paused Source',
      entityType: 'research_source',
      entityId: sourceId,
      details: src.sourceName || sourceId,
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, { success: true, source: src });
  }

  // POST /api/intelligence/runs (admin only, or valid RESEARCH_CRON_SECRET for scheduler)
  if (route === '/intelligence/runs' && method === 'POST') {
    const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }
    const body = parsedBody.data;

    let actorEmail = 'scheduler';
    let actorRole = 'system';
    let actorUserId: string | undefined;

    if (body.triggeredBy === 'scheduler') {
      const cronSecret = env.RESEARCH_CRON_SECRET?.trim();
      const provided = request.headers.get('x-research-cron-secret');
      if (!cronSecret || provided !== cronSecret) {
        return jsonResponse(request, env, { error: 'Unauthorized scheduler trigger' }, 401);
      }
    } else {
      const auth = await requireRole(request, env, ['admin']);
      if (auth.response) return auth.response;
      actorEmail = auth.session.email;
      actorRole = auth.session.role;
      actorUserId = auth.session.userId;
    }

    const {
      jobType = 'manual',
      targetLevel = 'N5',
      categories = ['kanji-reading', 'vocabulary-context', 'grammar-structure'],
      questionCount = 2,
      triggeredBy = 'admin',
      adminUploadedDoc,
    } = body;

    const state = await loadIntelligenceState(env);
    const nowIso = new Date().toISOString();
    const jobId = `job-${crypto.randomUUID().slice(0, 8)}`;

    if (adminUploadedDoc && adminUploadedDoc.title && adminUploadedDoc.text) {
      const docId = `doc-${crypto.randomUUID().slice(0, 8)}`;
      state.research_documents.unshift({
        id: docId,
        title: String(adminUploadedDoc.title).slice(0, 200),
        url: adminUploadedDoc.url || null,
        documentType: adminUploadedDoc.documentType || 'admin_upload',
        license: adminUploadedDoc.license || 'Academy-Owned',
        processingStatus: 'processed',
        wordCount: String(adminUploadedDoc.text).length,
        createdAt: nowIso,
      });
    }

    const job = {
      id: jobId,
      jobType,
      targetLevel,
      categories,
      questionCount,
      triggeredBy,
      status: 'completed',
      startedAt: nowIso,
      completedAt: nowIso,
      summary: `Edge research run (${jobType}) recorded for JLPT ${targetLevel}.`,
    };
    state.research_jobs.unshift(job);
    if (state.research_jobs.length > 100) {
      state.research_jobs = state.research_jobs.slice(0, 100);
    }

    await appendAuditLog(env, state, {
      actorUserId,
      actor: actorEmail,
      role: actorRole,
      action: 'Executed Research Run',
      entityType: 'research_job',
      entityId: jobId,
      details: `${jobType} / ${targetLevel}`,
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, { success: true, job });
  }

  // PATCH /api/intelligence/scheduler (admin only)
  if (route === '/intelligence/scheduler' && method === 'PATCH') {
    const auth = await requireRole(request, env, ['admin']);
    if (auth.response) return auth.response;

    const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }

    const state = await loadIntelligenceState(env);
    const updates = parsedBody.data || {};
    state.scheduler_config = {
      ...state.scheduler_config,
      ...(typeof updates.paused === 'boolean' ? { paused: updates.paused } : {}),
      ...(typeof updates.monthlyBudgetUsd === 'number' && updates.monthlyBudgetUsd >= 0
        ? { monthlyBudgetUsd: updates.monthlyBudgetUsd }
        : {}),
    };

    await appendAuditLog(env, state, {
      actorUserId: auth.session.userId,
      actor: auth.session.email,
      role: auth.session.role,
      action: state.scheduler_config.paused ? 'Scheduler Paused' : 'Scheduler Updated',
      entityType: 'scheduler_config',
      details: JSON.stringify(updates),
      status: 'info',
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, { success: true, scheduler: state.scheduler_config });
  }

  // POST /api/intelligence/review-queue/:questionId/action (teacher or admin)
  const reviewActionMatch = route.match(/^\/intelligence\/review-queue\/([^/]+)\/action$/);
  if (reviewActionMatch && method === 'POST') {
    const auth = await requireRole(request, env, ['teacher', 'admin']);
    if (auth.response) return auth.response;

    const questionId = decodeURIComponent(reviewActionMatch[1]);
    const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }

    const { action, notes, assignedTeacherEmail, edits } = parsedBody.data;
    if (!action) {
      return jsonResponse(request, env, { error: 'action is required' }, 400);
    }

    const state = await loadIntelligenceState(env);
    const question = state.question_bank.find((q: any) => q.id === questionId);
    if (!question) {
      return jsonResponse(
        request,
        env,
        { success: false, error: `Question ${questionId} not found` },
        404
      );
    }

    const nowIso = new Date().toISOString();
    if (edits && typeof edits === 'object') {
      if (edits.prompt) question.prompt = edits.prompt;
      if (Array.isArray(edits.options) && edits.options.length === 4) question.options = edits.options;
      if (typeof edits.correctIndex === 'number') question.correctIndex = edits.correctIndex;
      if (edits.explanation) question.explanation = edits.explanation;
      if (edits.membershipTier) question.membershipTier = edits.membershipTier;
    }

    state.teacher_approvals.unshift({
      id: crypto.randomUUID(),
      questionId: question.id,
      teacherEmail: auth.session.email,
      action,
      notes,
      createdAt: nowIso,
    });

    const queueItem = state.question_review_queue.find((item: any) => item.questionId === question.id);
    if (action === 'approved') {
      question.approvalStatus = 'approved';
      if (queueItem) {
        queueItem.status = 'completed';
        queueItem.updatedAt = nowIso;
      }
      state.publishing_events.unshift({
        id: crypto.randomUUID(),
        questionId: question.id,
        publishedBy: auth.session.email,
        publishedAt: nowIso,
      });
    } else if (action === 'rejected') {
      question.approvalStatus = 'rejected';
      if (queueItem) {
        queueItem.status = 'completed';
        queueItem.updatedAt = nowIso;
      }
    } else if (action === 'archived') {
      question.approvalStatus = 'archived';
      if (queueItem) {
        queueItem.status = 'completed';
        queueItem.updatedAt = nowIso;
      }
    } else if (action === 'requested_regeneration') {
      question.approvalStatus = 'draft';
      if (queueItem) {
        queueItem.status = 'regeneration_requested';
        queueItem.updatedAt = nowIso;
      }
    } else if (action === 'reassigned' && queueItem && assignedTeacherEmail) {
      queueItem.assignedTeacherEmail = assignedTeacherEmail;
      queueItem.status = 'in_review';
      queueItem.updatedAt = nowIso;
    }
    question.updatedAt = nowIso;

    await appendAuditLog(env, state, {
      actorUserId: auth.session.userId,
      actor: auth.session.email,
      role: auth.session.role,
      action: `Teacher ${action}`,
      entityType: 'question_bank',
      entityId: question.id,
      details: notes || `Action ${action} on ${question.id}`,
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, { success: true, question });
  }

  // POST /api/intelligence/review-queue/bulk (teacher or admin)
  if (route === '/intelligence/review-queue/bulk' && method === 'POST') {
    const auth = await requireRole(request, env, ['teacher', 'admin']);
    if (auth.response) return auth.response;

    const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }

    const { questionIds = [], action, notes } = parsedBody.data;
    if (!Array.isArray(questionIds) || questionIds.length === 0 || !action) {
      return jsonResponse(
        request,
        env,
        { error: 'questionIds array and action are required' },
        400
      );
    }

    const state = await loadIntelligenceState(env);
    const nowIso = new Date().toISOString();
    let updatedCount = 0;

    for (const qId of questionIds) {
      const question = state.question_bank.find((q: any) => q.id === qId);
      if (!question) continue;
      if (action === 'approved') {
        question.approvalStatus = 'approved';
        state.publishing_events.unshift({
          id: crypto.randomUUID(),
          questionId: question.id,
          publishedBy: auth.session.email,
          publishedAt: nowIso,
        });
      } else if (action === 'rejected') {
        question.approvalStatus = 'rejected';
      } else if (action === 'archived') {
        question.approvalStatus = 'archived';
      } else if (action === 'requested_regeneration') {
        question.approvalStatus = 'draft';
      }
      question.updatedAt = nowIso;
      state.teacher_approvals.unshift({
        id: crypto.randomUUID(),
        questionId: question.id,
        teacherEmail: auth.session.email,
        action,
        notes,
        createdAt: nowIso,
      });
      updatedCount++;
    }

    await appendAuditLog(env, state, {
      actorUserId: auth.session.userId,
      actor: auth.session.email,
      role: auth.session.role,
      action: `Bulk Teacher ${action}`,
      entityType: 'question_bank',
      details: `Updated ${updatedCount} questions`,
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, { success: true, updatedCount });
  }

  // PATCH /api/intelligence/entitlements/:tier (admin only)
  const entitlementMatch = route.match(/^\/intelligence\/entitlements\/([^/]+)$/);
  if (entitlementMatch && method === 'PATCH') {
    const auth = await requireRole(request, env, ['admin']);
    if (auth.response) return auth.response;

    const tier = decodeURIComponent(entitlementMatch[1]);
    const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }

    const state = await loadIntelligenceState(env);
    const current = state.membership_entitlements[tier];
    if (!current) {
      return jsonResponse(request, env, { error: 'Tier not found' }, 404);
    }

    state.membership_entitlements[tier] = {
      ...current,
      ...parsedBody.data,
      tier,
      updatedAt: new Date().toISOString(),
    };

    await appendAuditLog(env, state, {
      actorUserId: auth.session.userId,
      actor: auth.session.email,
      role: auth.session.role,
      action: 'Updated Entitlement Tier',
      entityType: 'membership_entitlements',
      entityId: tier,
      details: JSON.stringify(parsedBody.data),
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, {
      success: true,
      entitlement: state.membership_entitlements[tier],
    });
  }

  // POST /api/intelligence/competitors/scan (admin only)
  if (route === '/intelligence/competitors/scan' && method === 'POST') {
    const auth = await requireRole(request, env, ['admin']);
    if (auth.response) return auth.response;

    const state = await loadIntelligenceState(env);
    const nowIso = new Date().toISOString();
    const report = {
      id: `comp-rep-${crypto.randomUUID().slice(0, 8)}`,
      scannedAt: nowIso,
      triggeredBy: auth.session.email,
      profilesChecked: state.competitor_profiles.length,
      summary: 'Edge competitor intelligence scan completed.',
    };
    state.competitor_reports.unshift(report);

    await appendAuditLog(env, state, {
      actorUserId: auth.session.userId,
      actor: auth.session.email,
      role: auth.session.role,
      action: 'Competitor Intelligence Scan',
      entityType: 'competitor_reports',
      entityId: report.id,
      details: report.summary,
    });
    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, { success: true, report });
  }

  // POST /api/intelligence/exam-to-learning (authenticated user)
  if (route === '/intelligence/exam-to-learning' && method === 'POST') {
    const auth = await requireAuth(request, env);
    if (auth.response) return auth.response;

    const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request);
    if (!parsedBody.ok) {
      return jsonResponse(request, env, { error: parsedBody.error }, parsedBody.status);
    }

    const {
      examId = '',
      jlptLevel = 'N5',
      tier = 'free',
      incorrectQuestions = [],
    } = parsedBody.data;

    const state = await loadIntelligenceState(env);
    const entitlement = state.membership_entitlements[tier] || state.membership_entitlements.free;
    const nowIso = new Date().toISOString();
    const incorrectList = Array.isArray(incorrectQuestions) ? incorrectQuestions : [];

    const weakCategories = Array.from(new Set(incorrectList.map((q: any) => String(q.category || ''))));
    const weakGrammarPatterns = Array.from(
      new Set(incorrectList.flatMap((q: any) => q.grammarMappings || []))
    );
    const weakVocabularyTerms = Array.from(
      new Set(incorrectList.flatMap((q: any) => q.vocabularyMappings || []))
    );
    const weakKanjiChars = Array.from(
      new Set(incorrectList.flatMap((q: any) => q.kanjiMappings || []))
    );

    const recommendedSrsCards: { term: string; reading: string; meaning: string; category: string }[] = [];
    for (const v of state.vocabulary_library) {
      if (
        v.jlptLevel === jlptLevel &&
        (weakVocabularyTerms.some((t: string) => t.includes(v.term)) ||
          weakCategories.includes('vocabulary-context'))
      ) {
        recommendedSrsCards.push({
          term: v.term,
          reading: v.reading || v.term,
          meaning: v.meaning,
          category: 'vocabulary',
        });
      }
      if (recommendedSrsCards.length >= 6) break;
    }

    for (const g of state.grammar_library) {
      if (
        g.jlptLevel === jlptLevel &&
        (weakGrammarPatterns.some((p: string) => p.includes(g.pattern)) ||
          weakCategories.includes('grammar-structure'))
      ) {
        recommendedSrsCards.push({
          term: g.pattern,
          reading: g.reading || '',
          meaning: g.meaning,
          category: 'grammar',
        });
      }
      if (recommendedSrsCards.length >= 10) break;
    }

    const finalCards = entitlement?.allowsWeaknessRevision
      ? recommendedSrsCards
      : recommendedSrsCards.slice(0, 2);

    let existing = state.student_learning_progress.find(
      (p: any) => p.userId === auth.session.userId && p.jlptLevel === jlptLevel
    );
    if (existing) {
      existing.weakCategories = weakCategories;
      existing.weakGrammarPatterns = weakGrammarPatterns;
      existing.weakVocabularyTerms = weakVocabularyTerms;
      existing.weakKanjiChars = weakKanjiChars;
      existing.recommendedSrsCards = finalCards;
      existing.lastExamId = examId;
      existing.updatedAt = nowIso;
    } else {
      existing = {
        id: crypto.randomUUID(),
        userId: auth.session.userId,
        jlptLevel,
        weakCategories,
        weakGrammarPatterns,
        weakVocabularyTerms,
        weakKanjiChars,
        recommendedSrsCards: finalCards,
        lastExamId: examId,
        updatedAt: nowIso,
      };
      state.student_learning_progress.unshift(existing);
    }

    await saveIntelligenceState(env, state);

    return jsonResponse(request, env, {
      success: true,
      progress: existing,
      entitledAdaptiveRecommendations: Boolean(entitlement?.allowsWeaknessRevision),
      recommendedPracticeCount: finalCards.length,
    });
  }

  return null;
}
