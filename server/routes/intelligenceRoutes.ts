import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { executeResearchPipeline } from '../services/researchOrchestrator.js';
import { processBulkTeacherReview, processTeacherReviewAction } from '../agents/agent6Review.js';
import { getEntitledPublishedQuestions } from '../agents/agent7Publishing.js';
import { runCompetitorIntelligenceScan } from '../services/competitorIntel.js';
import { processExamToLearning } from '../services/examToLearning.js';
import { validatePermittedUrl } from '../services/securityGuard.js';
import { JLPTLevel, MembershipTier, ResearchSource } from '../types/intelligence.js';

export const intelligenceRouter = Router();

intelligenceRouter.use(async (_req: Request, _res: Response, next: NextFunction) => {
  try {
    await intelligenceStore.initialize();
  } catch (err) {
    console.warn('[IntelligenceRouter] Store initialization notice:', err);
  }
  next();
});

// 1. Overview & KPIs for FUJI INTELLIGENCE CENTRE
intelligenceRouter.get('/overview', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  const spend = intelligenceStore.getMonthlySpendSummary();
  const storage = intelligenceStore.getStorageStatus();
  const lastCompleted = s.research_jobs.find((j) => j.status === 'completed') || null;

  res.json({
    supabaseConfigured: storage.supabaseConfigured,
    cloudflareD1Configured: storage.cloudflareD1Configured,
    cloudflareKvConfigured: storage.cloudflareKvConfigured,
    activeStorageBackend: storage.activeStorageBackend,
    lastCloudSyncAt: storage.lastCloudSyncAt,
    lastCloudSyncError: storage.lastCloudSyncError,
    cloudHydratedFrom: storage.cloudHydratedFrom,
    scheduler: s.scheduler_config,
    kpis: {
      sourcesMonitored: s.research_sources.filter((x) => x.isActive).length,
      documentsDiscovered: s.research_documents.length,
      documentsProcessed: s.research_documents.filter((d) => d.processingStatus === 'processed').length,
      researchFindings: s.research_findings.length,
      questionsDrafted: s.question_bank.length,
      questionsValidated: s.question_bank.filter((q) => q.validationStatus === 'passed').length,
      questionsApproved: s.question_bank.filter((q) => q.approvalStatus === 'approved').length,
      questionsRejected: s.question_bank.filter((q) => q.approvalStatus === 'rejected').length,
      pendingTeacherReviews: s.question_bank.filter((q) => q.approvalStatus === 'pending_review' || q.approvalStatus === 'ai_generated').length,
      publishedVersions: s.publishing_events.length,
      vocabularyCount: s.vocabulary_library.length,
      grammarCount: s.grammar_library.length,
      kanjiCount: s.kanji_library.length,
      monthlyAiCostUsd: spend.totalCostUsd,
      monthlyAiCalls: spend.totalCalls,
      lastSuccessfulRunAt: lastCompleted?.completedAt || null,
    },
    recentJobs: s.research_jobs.slice(0, 20),
    recentFindings: s.research_findings.slice(0, 30),
    topicIntelligence: s.jlpt_topic_intelligence.slice(0, 40),
    blueprints: s.jlpt_question_blueprints,
  });
});

// 2. Source Registry CRUD
intelligenceRouter.get('/sources', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  res.json({ sources: s.research_sources, permissions: s.source_permissions });
});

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

intelligenceRouter.post('/sources', async (req: Request, res: Response) => {
  const { sourceName, url, sourceCategory = 'open_corpus', copyrightLicense = 'CC-BY-4.0', monitoringFrequency = 'weekly' } = req.body;
  if (!sourceName || !url) {
    return res.status(400).json({ error: 'sourceName and url are required' });
  }
  const rawUrl = String(url).trim();
  let hostname = '';
  try {
    hostname = new URL(rawUrl).hostname;
  } catch {
    return res.status(400).json({ error: 'Invalid URL' });
  }
  const normalizedIncoming = normalizeSourceUrl(rawUrl);
  const existingSource = intelligenceStore
    .getState()
    .research_sources.find(
      (s) =>
        normalizeSourceUrl(s.url) === normalizedIncoming ||
        s.url.trim().toLowerCase() === rawUrl.toLowerCase()
    );
  if (existingSource) {
    return res.status(409).json({
      error: `Source URL is already registered under "${existingSource.sourceName}" (${existingSource.id})`,
      existingSourceId: existingSource.id,
    });
  }
  const now = new Date().toISOString();
  const newSource: ResearchSource = {
    id: `src-${crypto.randomUUID().slice(0, 8)}`,
    sourceName,
    url: rawUrl,
    allowedDomain: hostname,
    sourceCategory,
    permissionStatus: 'permitted',
    copyrightLicense,
    allowedUsage: 'pattern_and_extraction',
    lastCheckedAt: null,
    lastModifiedAt: null,
    reliabilityScore: 0.9,
    monitoringFrequency,
    isActive: true,
    createdAt: now,
    updatedAt: now,
  };
  const check = validatePermittedUrl(rawUrl, [newSource]);
  if (!check.allowed) {
    return res.status(400).json({ error: check.reason });
  }
  intelligenceStore.getState().research_sources.unshift(newSource);
  intelligenceStore.commit();
  await intelligenceStore.logAudit({
    actor: 'Admin',
    role: 'admin',
    action: 'Added Permitted Source',
    entityType: 'research_source',
    entityId: newSource.id,
    details: `${sourceName} (${hostname})`,
    status: 'success',
  });
  return res.json({ success: true, source: newSource });
});

intelligenceRouter.patch('/sources/:id/toggle', (req: Request, res: Response) => {
  const src = intelligenceStore.getState().research_sources.find((x) => x.id === req.params.id);
  if (!src) return res.status(404).json({ error: 'Source not found' });
  src.isActive = !src.isActive;
  src.updatedAt = new Date().toISOString();
  intelligenceStore.commit();
  return res.json({ success: true, source: src });
});

// 3. Manual or Scheduled Research Run
intelligenceRouter.post('/runs', async (req: Request, res: Response) => {
  const cronSecret = process.env.RESEARCH_CRON_SECRET?.trim();
  const providedSecret = req.headers['x-research-cron-secret'];
  if (req.body?.triggeredBy === 'scheduler' && cronSecret && providedSecret !== cronSecret) {
    return res.status(401).json({ error: 'Unauthorized scheduler trigger' });
  }

  const {
    jobType = 'manual',
    targetLevel = 'N5',
    categories = ['kanji-reading', 'vocabulary-context', 'grammar-structure'],
    questionCount = 2,
    triggeredBy = 'admin',
    adminUploadedDoc,
  } = req.body as {
    jobType?: 'daily' | 'weekly' | 'monthly' | 'pre_exam' | 'manual' | 'competitor_scan';
    targetLevel?: JLPTLevel;
    categories?: string[];
    questionCount?: number;
    triggeredBy?: string;
    adminUploadedDoc?: { title: string; url?: string; text: string; license?: string; documentType?: 'admin_upload' | 'pdf' };
  };

  const job = await executeResearchPipeline({
    jobType,
    targetLevel,
    categories,
    questionCount,
    triggeredBy,
    adminUploadedDoc,
  });

  return res.json({ success: true, job });
});

intelligenceRouter.get('/jobs', (_req: Request, res: Response) => {
  res.json({ jobs: intelligenceStore.getState().research_jobs });
});

// 4. Scheduler Pause / Resume & Config
intelligenceRouter.get('/scheduler', (_req: Request, res: Response) => {
  res.json({ scheduler: intelligenceStore.getSchedulerConfig() });
});

intelligenceRouter.patch('/scheduler', async (req: Request, res: Response) => {
  const updated = intelligenceStore.updateSchedulerConfig(req.body || {});
  await intelligenceStore.logAudit({
    actor: 'Admin',
    role: 'admin',
    action: updated.paused ? 'Scheduler Paused' : 'Scheduler Updated',
    details: JSON.stringify(req.body || {}),
    status: 'info',
  });
  res.json({ success: true, scheduler: updated });
});

// 5. Documents, Extracted Libraries & Validations
intelligenceRouter.get('/documents', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  res.json({
    documents: s.research_documents,
    versions: s.research_document_versions,
    extractedContent: s.extracted_content.slice(0, 100),
  });
});

intelligenceRouter.get('/libraries', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  res.json({
    vocabulary: s.vocabulary_library,
    grammar: s.grammar_library,
    kanji: s.kanji_library,
    reading: s.reading_library,
    listening: s.listening_library,
  });
});

// 6. Teacher Review Queue & Approval Actions (Agent 6)
intelligenceRouter.get('/review-queue', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  const pendingQuestions = s.question_bank.filter(
    (q) => q.approvalStatus === 'pending_review' || q.approvalStatus === 'ai_generated'
  );
  res.json({
    pendingQuestions,
    queue: s.question_review_queue,
    validations: s.question_validations,
    approvals: s.teacher_approvals.slice(0, 50),
  });
});

intelligenceRouter.post('/review-queue/:questionId/action', async (req: Request, res: Response) => {
  const { teacherEmail = 'teacher@fujiacademy.jp', action, notes, assignedTeacherEmail, edits } = req.body;
  if (!action) return res.status(400).json({ error: 'action is required' });

  const result = await processTeacherReviewAction({
    questionId: req.params.questionId,
    teacherEmail,
    action,
    notes,
    assignedTeacherEmail,
    edits,
  });
  if (!result.success) return res.status(404).json(result);
  return res.json(result);
});

intelligenceRouter.post('/review-queue/bulk', async (req: Request, res: Response) => {
  const { questionIds = [], teacherEmail = 'teacher@fujiacademy.jp', action, notes } = req.body;
  if (!Array.isArray(questionIds) || questionIds.length === 0 || !action) {
    return res.status(400).json({ error: 'questionIds array and action are required' });
  }
  const result = await processBulkTeacherReview({ questionIds, teacherEmail, action, notes });
  return res.json({ success: true, ...result });
});

// 7. Published Question Bank & Membership Entitlements (Agent 7)
intelligenceRouter.get('/question-bank/all', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  res.json({
    questions: s.question_bank,
    validations: s.question_validations,
    publishingEvents: s.publishing_events,
    versions: s.question_versions,
  });
});

intelligenceRouter.get('/student/entitled-questions', (req: Request, res: Response) => {
  const tier = ((req.query.tier as string) || 'free') as MembershipTier;
  const level = req.query.level as string | undefined;
  const category = req.query.category as string | undefined;
  const questions = getEntitledPublishedQuestions({ tier, level, category });
  const entitlement = intelligenceStore.getState().membership_entitlements[tier] || intelligenceStore.getState().membership_entitlements.free;
  res.json({ tier, entitlement, questions, freeTemplates: intelligenceStore.getState().exam_templates });
});

intelligenceRouter.get('/entitlements', (_req: Request, res: Response) => {
  res.json({ entitlements: intelligenceStore.getState().membership_entitlements });
});

intelligenceRouter.patch('/entitlements/:tier', (req: Request, res: Response) => {
  const tier = req.params.tier as MembershipTier;
  const current = intelligenceStore.getState().membership_entitlements[tier];
  if (!current) return res.status(404).json({ error: 'Tier not found' });
  intelligenceStore.getState().membership_entitlements[tier] = {
    ...current,
    ...req.body,
    tier,
    updatedAt: new Date().toISOString(),
  };
  intelligenceStore.commit();
  return res.json({ success: true, entitlement: intelligenceStore.getState().membership_entitlements[tier] });
});

// 8. Competitor Intelligence
intelligenceRouter.get('/competitors', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  res.json({
    profiles: s.competitor_profiles,
    observations: s.competitor_observations,
    reports: s.competitor_reports,
  });
});

intelligenceRouter.post('/competitors/scan', async (_req: Request, res: Response) => {
  const result = await runCompetitorIntelligenceScan();
  res.json({ success: true, ...result });
});

// 9. Exam-to-Learning Connection
intelligenceRouter.post('/exam-to-learning', (req: Request, res: Response) => {
  const { userId = 'guest', examId, jlptLevel = 'N5', tier = 'free', incorrectQuestions = [] } = req.body;
  const result = processExamToLearning({ userId, examId, jlptLevel, tier, incorrectQuestions });
  res.json({ success: true, ...result });
});

// 10. AI Cost, Usage & Audit Logs
intelligenceRouter.get('/usage-and-logs', (_req: Request, res: Response) => {
  const s = intelligenceStore.getState();
  res.json({
    monthlySpend: intelligenceStore.getMonthlySpendSummary(),
    monthlyBudgetUsd: s.scheduler_config.monthlyBudgetUsd,
    aiUsageLogs: s.ai_usage_logs.slice(0, 100),
    auditLogs: s.research_audit_logs.slice(0, 100),
  });
});
