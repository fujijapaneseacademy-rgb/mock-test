import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { JLPTLevel, MembershipTier, StudentLearningProgressRecord } from '../types/intelligence.js';

export interface ExamCompletionInput {
  userId: string;
  examId: string;
  jlptLevel: JLPTLevel;
  tier: MembershipTier;
  incorrectQuestions: {
    id: string;
    category: string;
    prompt: string;
    vocabularyMappings?: string[];
    grammarMappings?: string[];
    kanjiMappings?: string[];
  }[];
}

/**
 * Connects every examination outcome to Vocabulary, Grammar, Kanji, and SRS revision,
 * respecting server-side membership entitlements.
 */
export function processExamToLearning(input: ExamCompletionInput): {
  progress: StudentLearningProgressRecord;
  entitledAdaptiveRecommendations: boolean;
  recommendedPracticeCount: number;
} {
  const state = intelligenceStore.getState();
  const entitlement = state.membership_entitlements[input.tier] || state.membership_entitlements.free;
  const now = new Date().toISOString();

  const weakCategories = Array.from(new Set(input.incorrectQuestions.map((q) => q.category)));
  const weakGrammarPatterns = Array.from(
    new Set(input.incorrectQuestions.flatMap((q) => q.grammarMappings || []))
  );
  const weakVocabularyTerms = Array.from(
    new Set(input.incorrectQuestions.flatMap((q) => q.vocabularyMappings || []))
  );
  const weakKanjiChars = Array.from(
    new Set(input.incorrectQuestions.flatMap((q) => q.kanjiMappings || []))
  );

  // Pull matching approved library items for targeted revision
  const recommendedSrsCards: { term: string; reading: string; meaning: string; category: string }[] = [];

  for (const v of state.vocabulary_library) {
    if (
      v.jlptLevel === input.jlptLevel &&
      (weakVocabularyTerms.some((t) => t.includes(v.term)) || weakCategories.includes('vocabulary-context'))
    ) {
      recommendedSrsCards.push({ term: v.term, reading: v.reading, meaning: v.meaning, category: 'vocabulary' });
    }
    if (recommendedSrsCards.length >= 6) break;
  }

  for (const g of state.grammar_library) {
    if (
      g.jlptLevel === input.jlptLevel &&
      (weakGrammarPatterns.some((p) => p.includes(g.pattern)) || weakCategories.includes('grammar-structure'))
    ) {
      recommendedSrsCards.push({ term: g.pattern, reading: g.reading || '', meaning: g.meaning, category: 'grammar' });
    }
    if (recommendedSrsCards.length >= 10) break;
  }

  let existing = state.student_learning_progress.find(
    (p) => p.userId === input.userId && p.jlptLevel === input.jlptLevel
  );

  if (existing) {
    existing.weakCategories = weakCategories;
    existing.weakGrammarPatterns = weakGrammarPatterns;
    existing.weakVocabularyTerms = weakVocabularyTerms;
    existing.weakKanjiChars = weakKanjiChars;
    existing.recommendedSrsCards = entitlement.allowsWeaknessRevision ? recommendedSrsCards : recommendedSrsCards.slice(0, 2);
    existing.lastExamId = input.examId;
    existing.updatedAt = now;
  } else {
    existing = {
      id: crypto.randomUUID(),
      userId: input.userId,
      jlptLevel: input.jlptLevel,
      weakCategories,
      weakGrammarPatterns,
      weakVocabularyTerms,
      weakKanjiChars,
      recommendedSrsCards: entitlement.allowsWeaknessRevision ? recommendedSrsCards : recommendedSrsCards.slice(0, 2),
      lastExamId: input.examId,
      updatedAt: now,
    };
    state.student_learning_progress.unshift(existing);
  }

  intelligenceStore.commit();
  return {
    progress: existing,
    entitledAdaptiveRecommendations: entitlement.allowsWeaknessRevision,
    recommendedPracticeCount: existing.recommendedSrsCards.length,
  };
}
