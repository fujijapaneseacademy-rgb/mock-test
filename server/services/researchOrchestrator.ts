import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { runDiscoveryAgent } from '../agents/agent1Discovery.js';
import { runDocumentIntelligenceAgent } from '../agents/agent2Document.js';
import { runPatternAnalysisAgent } from '../agents/agent3Pattern.js';
import { runQuestionGenerationAgent } from '../agents/agent4Generator.js';
import { runQualityValidationAgent } from '../agents/agent5Validator.js';
import { enqueueQuestionsForTeacherReview } from '../agents/agent6Review.js';
import { runCompetitorIntelligenceScan } from './competitorIntel.js';
import { ExamTrack, JLPTLevel, ResearchJob } from '../types/intelligence.js';

let schedulerTimer: NodeJS.Timeout | null = null;

export interface RunPipelineParams {
  jobType: ResearchJob['jobType'];
  targetLevel?: JLPTLevel;
  track?: ExamTrack;
  categories?: string[];
  questionCount?: number;
  triggeredBy?: string;
  adminUploadedDoc?: { title: string; url?: string; text: string; license?: string; documentType?: 'admin_upload' | 'pdf' };
}

/**
 * Executes the 7-Agent Autonomous Research Pipeline with retry support & full audit logging.
 */
export async function executeResearchPipeline(params: RunPipelineParams): Promise<ResearchJob> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const targetLevel = params.targetLevel || 'N5';
  const track: ExamTrack = params.track || (targetLevel.endsWith('Q') ? 'nat_test' : 'jlpt');

  const job: ResearchJob = {
    id: crypto.randomUUID(),
    jobType: params.jobType,
    targetLevel,
    status: 'running',
    currentAgent: 'Agent1:Discovery',
    retryCount: 0,
    maxRetries: 3,
    sourcesChecked: 0,
    documentsDiscovered: 0,
    documentsProcessed: 0,
    findingsGenerated: 0,
    questionsDrafted: 0,
    questionsValidated: 0,
    questionsRejected: 0,
    estimatedCostUsd: 0,
    triggeredBy: params.triggeredBy || 'admin',
    startedAt: now,
    completedAt: null,
    createdAt: now,
  };

  state.research_jobs.unshift(job);
  intelligenceStore.commit();

  const startSpend = intelligenceStore.getMonthlySpendSummary().totalCostUsd;

  try {
    // Agent 1: Discovery
    job.currentAgent = 'Agent1:Discovery';
    const discovery = await runDiscoveryAgent({
      jobId: job.id,
      targetLevel,
      adminUploadedDoc: params.adminUploadedDoc,
    });
    job.sourcesChecked = discovery.sourcesChecked;
    job.documentsDiscovered = discovery.newDocuments.length + discovery.updatedDocuments.length;
    job.findingsGenerated += discovery.findings.length;

    // Agent 2: Document Intelligence
    job.currentAgent = 'Agent2:DocumentIntelligence';
    const docsToProcess = [...discovery.newDocuments, ...discovery.updatedDocuments];
    if (docsToProcess.length > 0) {
      const docRes = await runDocumentIntelligenceAgent({
        jobId: job.id,
        targetLevel,
        documents: docsToProcess,
      });
      job.documentsProcessed = docRes.processedCount;
    }

    // Agent 3: JLPT Pattern Analysis
    job.currentAgent = 'Agent3:PatternAnalysis';
    const patternRes = await runPatternAnalysisAgent({
      jobId: job.id,
      track,
      targetLevel,
    });
    job.findingsGenerated += patternRes.findings.length;

    // Agent 4: Original Question Generation
    job.currentAgent = 'Agent4:QuestionGenerator';
    const genRes = await runQuestionGenerationAgent({
      jobId: job.id,
      track,
      targetLevel,
      count: params.questionCount || 2,
      categories: params.categories,
    });
    job.questionsDrafted = genRes.draftedQuestions.length;

    // Agent 5: Japanese Quality Validation
    job.currentAgent = 'Agent5:QualityValidator';
    const valRes = await runQualityValidationAgent({
      jobId: job.id,
      questions: genRes.draftedQuestions,
    });
    job.questionsValidated = valRes.validated.length;
    job.questionsRejected = valRes.rejected.length;

    // Agent 6: Academic Review Queue Dispatch (Never auto-publishes!)
    job.currentAgent = 'Agent6:AcademicReview';
    enqueueQuestionsForTeacherReview(valRes.validated);

    // Competitor scan on weekly/monthly/competitor_scan jobs
    if (params.jobType === 'weekly' || params.jobType === 'monthly' || params.jobType === 'competitor_scan') {
      job.currentAgent = 'CompetitorIntelligence';
      await runCompetitorIntelligenceScan(job.id);
    }

    const endSpend = intelligenceStore.getMonthlySpendSummary().totalCostUsd;
    job.estimatedCostUsd = Number(Math.max(0, endSpend - startSpend).toFixed(6));
    job.status = 'completed';
    job.currentAgent = null;
    job.completedAt = new Date().toISOString();

    await intelligenceStore.logAudit({
      actor: params.triggeredBy || 'scheduler',
      role: 'admin',
      action: `Research Job Completed (${params.jobType} · ${targetLevel})`,
      entityType: 'research_job',
      entityId: job.id,
      details: `Checked ${job.sourcesChecked} sources, drafted ${job.questionsDrafted}, validated ${job.questionsValidated}, rejected ${job.questionsRejected}.`,
      status: 'success',
    });
  } catch (err: any) {
    job.retryCount += 1;
    job.status = 'failed';
    job.errorMessage = err?.message || 'Unknown pipeline error';
    job.completedAt = new Date().toISOString();

    await intelligenceStore.logAudit({
      actor: params.triggeredBy || 'scheduler',
      role: 'admin',
      action: `Research Job Failed (${params.jobType} · ${targetLevel})`,
      entityType: 'research_job',
      entityId: job.id,
      details: job.errorMessage || 'Pipeline failure',
      status: 'error',
    });
  }

  intelligenceStore.commit();
  return job;
}

/**
 * Starts the background research scheduler (checks every 60 minutes without blocking Express).
 */
export function startResearchScheduler() {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(async () => {
    const cfg = intelligenceStore.getSchedulerConfig();
    if (cfg.paused) return;

    const now = Date.now();
    const hoursSince = (iso: string | null) => (iso ? (now - new Date(iso).getTime()) / 3600000 : Infinity);

    if (cfg.dailyEnabled && hoursSince(cfg.lastDailyRunAt) >= 24) {
      intelligenceStore.updateSchedulerConfig({ lastDailyRunAt: new Date().toISOString() });
      await executeResearchPipeline({ jobType: 'daily', targetLevel: 'N5', questionCount: 2, triggeredBy: 'daily-scheduler' });
    } else if (cfg.weeklyEnabled && hoursSince(cfg.lastWeeklyRunAt) >= 168) {
      intelligenceStore.updateSchedulerConfig({ lastWeeklyRunAt: new Date().toISOString() });
      await executeResearchPipeline({ jobType: 'weekly', targetLevel: 'N3', questionCount: 3, triggeredBy: 'weekly-scheduler' });
    } else if (cfg.monthlyEnabled && hoursSince(cfg.lastMonthlyRunAt) >= 720) {
      intelligenceStore.updateSchedulerConfig({ lastMonthlyRunAt: new Date().toISOString() });
      await executeResearchPipeline({ jobType: 'monthly', targetLevel: 'N2', questionCount: 3, triggeredBy: 'monthly-scheduler' });
    } else if (cfg.preExamEnabled && cfg.targetExamDate) {
      const daysUntilExam = (new Date(cfg.targetExamDate).getTime() - now) / (1000 * 60 * 60 * 24);
      if (daysUntilExam >= 0 && daysUntilExam <= 45 && hoursSince(cfg.lastPreExamRunAt) >= 72) {
        intelligenceStore.updateSchedulerConfig({ lastPreExamRunAt: new Date().toISOString() });
        await executeResearchPipeline({ jobType: 'pre_exam', targetLevel: 'N3', questionCount: 3, triggeredBy: 'pre-exam-scheduler' });
      }
    }
  }, 60 * 60 * 1000);
}
