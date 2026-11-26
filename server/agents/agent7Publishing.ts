import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { IntelligenceQuestion, MembershipTier, PublishingEvent } from '../types/intelligence.js';

/**
 * AGENT 7: CONTENT PUBLISHING AND MEMBERSHIP AGENT
 * Publishes teacher-approved questions with version numbers,
 * updates central libraries, and enforces Free / Pro / Premium entitlements.
 */
export async function publishApprovedQuestion(
  question: IntelligenceQuestion,
  publishedBy: string
): Promise<PublishingEvent> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();

  // Never mutate an already-published version in-place without incrementing version
  if (question.publishedAt) {
    question.version += 1;
  }
  question.approvalStatus = 'approved';
  question.publishedAt = now;
  question.updatedAt = now;

  // Record immutable version snapshot
  state.question_versions.unshift({
    id: crypto.randomUUID(),
    questionId: question.id,
    versionNumber: question.version,
    snapshot: {
      prompt: question.prompt,
      options: question.options,
      correctIndex: question.correctIndex,
      explanation: question.explanation,
      membershipTier: question.membershipTier,
    },
    changedBy: publishedBy,
    changeReason: `Published v${question.version} after teacher approval`,
    createdAt: now,
  });

  // Approve linked vocabulary/grammar/kanji items from same level if pending
  for (const v of state.vocabulary_library) {
    if (v.jlptLevel === question.jlptLevel && v.approvalStatus === 'pending_review') {
      if (question.vocabularyMappings.some((m) => m.includes(v.term))) {
        v.approvalStatus = 'approved';
      }
    }
  }
  for (const g of state.grammar_library) {
    if (g.jlptLevel === question.jlptLevel && g.approvalStatus === 'pending_review') {
      if (question.grammarMappings.some((m) => m.includes(g.pattern))) {
        g.approvalStatus = 'approved';
      }
    }
  }

  const targetTiers: MembershipTier[] =
    question.membershipTier === 'premium'
      ? ['premium']
      : question.membershipTier === 'pro'
      ? ['pro', 'premium']
      : ['free', 'pro', 'premium'];

  const event: PublishingEvent = {
    id: crypto.randomUUID(),
    entityType: 'question_bank',
    entityId: question.id,
    versionNumber: question.version,
    publishedBy,
    targetTiers,
    publishedAt: now,
  };
  state.publishing_events.unshift(event);

  intelligenceStore.commit();
  return event;
}

/**
 * Filters published questions strictly by server-side membership tier.
 * Unapproved questions are NEVER exposed to students.
 * Free tier retains its fixed examination template and does not receive Pro/Premium research drops.
 */
export function getEntitledPublishedQuestions(params: {
  tier: MembershipTier;
  level?: string;
  category?: string;
}): IntelligenceQuestion[] {
  const state = intelligenceStore.getState();
  const entitlement = state.membership_entitlements[params.tier] || state.membership_entitlements.free;

  if (!entitlement.allowsNewApprovedQuestions) {
    return [];
  }

  return state.question_bank.filter((q) => {
    if (q.approvalStatus !== 'approved') return false;
    if (params.level && q.jlptLevel !== params.level) return false;
    if (params.category && q.category !== params.category) return false;

    if (params.tier === 'pro' && q.membershipTier === 'premium') return false;
    return true;
  });
}
