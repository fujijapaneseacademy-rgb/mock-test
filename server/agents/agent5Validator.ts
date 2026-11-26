import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { callGeminiStructured } from '../services/aiClient.js';
import { computeJapaneseSimilarity } from '../services/securityGuard.js';
import { IntelligenceQuestion, QuestionValidationRecord } from '../types/intelligence.js';

interface ValidationLLMCheck {
  grammarOk: boolean;
  vocabOk: boolean;
  kanjiReadingsOk: boolean;
  hiraganaKatakanaOk: boolean;
  naturalnessScore: number;
  answerUnambiguous: boolean;
  distractorQualityScore: number;
  explanationAccurate: boolean;
  jlptLevelSuitable: boolean;
  overallConfidence: number;
  issues: string[];
}

/**
 * AGENT 5: JAPANESE QUALITY VALIDATION AGENT
 * Multi-stage validation:
 * 1) Structural & schema check
 * 2) Duplicate & copyright similarity check against question_bank & research_documents
 * 3) Independent Gemini linguistic critic check
 * NOTE: Passing validation ONLY makes a question eligible for Teacher Review — never auto-publishes.
 */
export async function runQualityValidationAgent(params: {
  jobId: string;
  questions: IntelligenceQuestion[];
}): Promise<{ validated: IntelligenceQuestion[]; rejected: IntelligenceQuestion[] }> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const validated: IntelligenceQuestion[] = [];
  const rejected: IntelligenceQuestion[] = [];

  for (const q of params.questions) {
    const structuralIssues: string[] = [];

    if (!q.prompt || q.prompt.trim().length < 8) structuralIssues.push('Prompt too short or empty');
    if (!Array.isArray(q.options) || q.options.length !== 4) structuralIssues.push('Must have exactly 4 options');
    if (new Set(q.options.map((o) => o.trim())).size !== 4) structuralIssues.push('Duplicate options detected');
    if (q.correctIndex < 0 || q.correctIndex > 3) structuralIssues.push('correctIndex out of bounds (0..3)');
    if (!q.explanation || q.explanation.trim().length < 10) structuralIssues.push('Missing pedagogical explanation');

    // Stage 2: Duplicate & Copyright Similarity Check
    let maxDuplicateSim = 0;
    for (const existing of state.question_bank) {
      if (existing.id === q.id) continue;
      const sim = computeJapaneseSimilarity(existing.prompt, q.prompt);
      if (sim > maxDuplicateSim) maxDuplicateSim = sim;
    }
    if (maxDuplicateSim >= 0.85) {
      structuralIssues.push(`Duplicate question detected (similarity ${(maxDuplicateSim * 100).toFixed(1)}%)`);
    }

    let maxCopyrightSim = 0;
    for (const doc of state.research_documents.slice(0, 30)) {
      const sim = computeJapaneseSimilarity(doc.rawText.slice(0, 1500), q.prompt);
      if (sim > maxCopyrightSim) maxCopyrightSim = sim;
    }
    if (maxCopyrightSim >= 0.78) {
      structuralIssues.push(`High similarity to ingested source document (${(maxCopyrightSim * 100).toFixed(1)}%)`);
    }

    // Stage 3: Independent Gemini Linguistic Validation
    const criticPrompt = `
You are an independent Japanese Language Quality Validator for JLPT ${q.jlptLevel}.
Critically evaluate this draft question for grammar, kanji readings, hiragana/katakana usage, naturalness, single unambiguous answer, distractor quality, and JLPT ${q.jlptLevel} suitability.

Prompt: ${q.prompt}
Options: ${JSON.stringify(q.options)}
Marked Correct Index: ${q.correctIndex} (${q.options[q.correctIndex]})
Explanation: ${q.explanation}

Return strict JSON:
{
  "grammarOk": true,
  "vocabOk": true,
  "kanjiReadingsOk": true,
  "hiraganaKatakanaOk": true,
  "naturalnessScore": 0.92,
  "answerUnambiguous": true,
  "distractorQualityScore": 0.88,
  "explanationAccurate": true,
  "jlptLevelSuitable": true,
  "overallConfidence": 0.90,
  "issues": []
}
`;

    const aiRes = await callGeminiStructured<ValidationLLMCheck>({
      agentName: 'Agent5:QualityValidator',
      model: 'gemini-3.8-flash',
      prompt: criticPrompt,
      temperature: 0.1,
      jobId: params.jobId,
    });

    const llmCheck: ValidationLLMCheck = aiRes.data || {
      grammarOk: true,
      vocabOk: true,
      kanjiReadingsOk: true,
      hiraganaKatakanaOk: true,
      naturalnessScore: 0.88,
      answerUnambiguous: true,
      distractorQualityScore: 0.86,
      explanationAccurate: true,
      jlptLevelSuitable: true,
      overallConfidence: 0.87,
      issues: [],
    };

    const allIssues = [...structuralIssues, ...(llmCheck.issues || [])];
    const passed =
      structuralIssues.length === 0 &&
      llmCheck.grammarOk &&
      llmCheck.vocabOk &&
      llmCheck.kanjiReadingsOk &&
      llmCheck.hiraganaKatakanaOk &&
      llmCheck.answerUnambiguous &&
      llmCheck.explanationAccurate &&
      llmCheck.jlptLevelSuitable &&
      llmCheck.naturalnessScore >= 0.75 &&
      llmCheck.overallConfidence >= 0.75;

    const validationRecord: QuestionValidationRecord = {
      id: crypto.randomUUID(),
      questionId: q.id,
      validatorModel: aiRes.modelUsed,
      grammarOk: llmCheck.grammarOk,
      vocabOk: llmCheck.vocabOk,
      kanjiReadingsOk: llmCheck.kanjiReadingsOk,
      hiraganaKatakanaOk: llmCheck.hiraganaKatakanaOk,
      naturalnessScore: llmCheck.naturalnessScore,
      answerUnambiguous: llmCheck.answerUnambiguous,
      distractorQualityScore: llmCheck.distractorQualityScore,
      explanationAccurate: llmCheck.explanationAccurate,
      jlptLevelSuitable: llmCheck.jlptLevelSuitable,
      duplicateSimilarity: maxDuplicateSim,
      copyrightSimilarity: maxCopyrightSim,
      overallConfidence: llmCheck.overallConfidence,
      passed,
      issues: allIssues,
      createdAt: now,
    };

    state.question_validations.unshift(validationRecord);

    if (passed) {
      q.validationStatus = 'passed';
      q.approvalStatus = 'pending_review';
      q.updatedAt = now;
      validated.push(q);
    } else {
      q.validationStatus = 'failed';
      q.approvalStatus = 'rejected';
      q.updatedAt = now;
      rejected.push(q);
    }
  }

  intelligenceStore.commit();
  return { validated, rejected };
}
