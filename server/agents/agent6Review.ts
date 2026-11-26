import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { IntelligenceQuestion, QuestionReviewQueueItem, TeacherApprovalRecord } from '../types/intelligence.js';
import { publishApprovedQuestion } from './agent7Publishing.js';

/**
 * AGENT 6: ACADEMIC REVIEW AGENT
 * Manages the Teacher Review Queue. AI confidence alone NEVER publishes questions.
 */
export function enqueueQuestionsForTeacherReview(questions: IntelligenceQuestion[]): QuestionReviewQueueItem[] {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const enqueued: QuestionReviewQueueItem[] = [];

  for (const q of questions) {
    if (q.validationStatus !== 'passed') continue;
    const existing = state.question_review_queue.find((item) => item.questionId === q.id);
    if (existing) continue;

    const latestValidation = state.question_validations.find((v) => v.questionId === q.id);
    const duplicateWarnings =
      latestValidation && latestValidation.duplicateSimilarity > 0.65
        ? [`Moderate similarity (${(latestValidation.duplicateSimilarity * 100).toFixed(1)}%) to existing item`]
        : [];

    const queueItem: QuestionReviewQueueItem = {
      id: crypto.randomUUID(),
      questionId: q.id,
      priority: q.jlptLevel === 'N1' || q.jlptLevel === 'N2' ? 'high' : 'normal',
      status: 'pending',
      validationWarnings: latestValidation?.issues || [],
      duplicateWarnings,
      createdAt: now,
      updatedAt: now,
    };
    state.question_review_queue.unshift(queueItem);
    enqueued.push(queueItem);
  }

  intelligenceStore.commit();
  return enqueued;
}

export async function processTeacherReviewAction(params: {
  questionId: string;
  teacherEmail: string;
  action: 'approved' | 'rejected' | 'edited' | 'requested_regeneration' | 'reassigned' | 'archived';
  notes?: string;
  assignedTeacherEmail?: string;
  edits?: Partial<Pick<IntelligenceQuestion, 'prompt' | 'options' | 'correctIndex' | 'explanation' | 'membershipTier'>>;
}): Promise<{ success: boolean; question?: IntelligenceQuestion; error?: string }> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const question = state.question_bank.find((q) => q.id === params.questionId);
  if (!question) {
    return { success: false, error: `Question ${params.questionId} not found` };
  }

  // Apply teacher edits if provided
  if (params.edits) {
    if (params.edits.prompt) question.prompt = params.edits.prompt;
    if (Array.isArray(params.edits.options) && params.edits.options.length === 4) {
      question.options = params.edits.options;
    }
    if (typeof params.edits.correctIndex === 'number') question.correctIndex = params.edits.correctIndex;
    if (params.edits.explanation) question.explanation = params.edits.explanation;
    if (params.edits.membershipTier) question.membershipTier = params.edits.membershipTier;
  }

  const approvalRecord: TeacherApprovalRecord = {
    id: crypto.randomUUID(),
    questionId: question.id,
    teacherEmail: params.teacherEmail,
    action: params.action,
    notes: params.notes,
    createdAt: now,
  };
  state.teacher_approvals.unshift(approvalRecord);

  const queueItem = state.question_review_queue.find((item) => item.questionId === question.id);

  if (params.action === 'approved') {
    question.approvalStatus = 'approved';
    if (queueItem) {
      queueItem.status = 'completed';
      queueItem.updatedAt = now;
    }
    await publishApprovedQuestion(question, params.teacherEmail);
  } else if (params.action === 'rejected') {
    question.approvalStatus = 'rejected';
    if (queueItem) {
      queueItem.status = 'completed';
      queueItem.updatedAt = now;
    }
  } else if (params.action === 'archived') {
    question.approvalStatus = 'archived';
    if (queueItem) {
      queueItem.status = 'completed';
      queueItem.updatedAt = now;
    }
  } else if (params.action === 'requested_regeneration') {
    question.approvalStatus = 'draft';
    if (queueItem) {
      queueItem.status = 'regeneration_requested';
      queueItem.updatedAt = now;
    }
  } else if (params.action === 'reassigned' && queueItem && params.assignedTeacherEmail) {
    queueItem.assignedTeacherEmail = params.assignedTeacherEmail;
    queueItem.status = 'in_review';
    queueItem.updatedAt = now;
  }

  question.updatedAt = now;
  intelligenceStore.commit();

  await intelligenceStore.logAudit({
    actor: params.teacherEmail,
    role: 'teacher',
    action: `Teacher ${params.action}`,
    entityType: 'question_bank',
    entityId: question.id,
    details: params.notes || `Teacher marked ${question.id} as ${params.action}`,
    status: params.action === 'rejected' ? 'warning' : 'success',
  });

  return { success: true, question };
}

export async function processBulkTeacherReview(params: {
  questionIds: string[];
  teacherEmail: string;
  action: 'approved' | 'rejected' | 'archived';
  notes?: string;
}): Promise<{ processed: number; failed: number }> {
  let processed = 0;
  let failed = 0;
  for (const id of params.questionIds) {
    const res = await processTeacherReviewAction({
      questionId: id,
      teacherEmail: params.teacherEmail,
      action: params.action,
      notes: params.notes,
    });
    if (res.success) processed++;
    else failed++;
  }
  return { processed, failed };
}
