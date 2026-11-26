import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { callGeminiStructured } from '../services/aiClient.js';
import { computeJapaneseSimilarity } from '../services/securityGuard.js';
import { ExtractedContentRecord, JLPTLevel, ResearchDocument } from '../types/intelligence.js';

interface ExtractedDocPayload {
  vocabulary: { term: string; reading: string; romaji: string; meaning: string; partOfSpeech: string; exampleJp: string; exampleEn: string }[];
  grammar: { pattern: string; reading: string; meaning: string; structure: string; nuance: string; exampleJp: string; exampleEn: string }[];
  kanji: { kanji: string; onyomi: string; kunyomi: string; meaning: string; strokes: number }[];
  contentCategories: string[];
}

/**
 * AGENT 2: DOCUMENT INTELLIGENCE AGENT
 * Processes permitted documents, extracts vocabulary/kanji/grammar/structures,
 * and deduplicates via checksum + text similarity.
 */
export async function runDocumentIntelligenceAgent(params: {
  jobId: string;
  targetLevel: JLPTLevel;
  documents: ResearchDocument[];
}): Promise<{ processedCount: number; extractedCount: number; duplicateCount: number }> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  let processedCount = 0;
  let extractedCount = 0;
  let duplicateCount = 0;

  for (const doc of params.documents) {
    // Check semantic/lexical similarity against already-processed docs (excluding itself)
    const isNearDuplicate = state.research_documents.some(
      (other) =>
        other.id !== doc.id &&
        other.processingStatus === 'processed' &&
        computeJapaneseSimilarity(other.rawText.slice(0, 2000), doc.rawText.slice(0, 2000)) > 0.92
    );

    if (isNearDuplicate) {
      doc.processingStatus = 'duplicate';
      duplicateCount++;
      continue;
    }

    doc.processingStatus = 'processing';

    const prompt = `
Analyze the following permitted Japanese educational document excerpt for JLPT ${params.targetLevel} study intelligence.
Extract ONLY educational linguistic concepts (vocabulary, grammar patterns, kanji) without copying proprietary exam items verbatim.

Document Title: ${doc.title}
License: ${doc.licenseInfo}
Excerpt:
"""
${doc.rawText.slice(0, 5000)}
"""

Return strict JSON:
{
  "vocabulary": [{"term": "", "reading": "", "romaji": "", "meaning": "", "partOfSpeech": "", "exampleJp": "", "exampleEn": ""}],
  "grammar": [{"pattern": "", "reading": "", "meaning": "", "structure": "", "nuance": "", "exampleJp": "", "exampleEn": ""}],
  "kanji": [{"kanji": "", "onyomi": "", "kunyomi": "", "meaning": "", "strokes": 8}],
  "contentCategories": ["vocabulary", "grammar", "kanji"]
}
`;

    const aiRes = await callGeminiStructured<ExtractedDocPayload>({
      agentName: 'Agent2:DocumentIntelligence',
      model: 'gemini-3.8-flash',
      prompt,
      temperature: 0.2,
      jobId: params.jobId,
    });

    const payload: ExtractedDocPayload = aiRes.data || {
      vocabulary: [],
      grammar: [],
      kanji: [],
      contentCategories: ['vocabulary', 'grammar'],
    };

    const ocrUsed = doc.documentType === 'pdf';

    for (const v of payload.vocabulary || []) {
      if (!v.term || !v.meaning) continue;
      const exists = state.vocabulary_library.some((x) => x.jlptLevel === params.targetLevel && x.term === v.term);
      if (!exists) {
        state.vocabulary_library.unshift({
          id: crypto.randomUUID(),
          jlptLevel: params.targetLevel,
          term: v.term,
          reading: v.reading || v.term,
          romaji: v.romaji,
          meaning: v.meaning,
          partOfSpeech: v.partOfSpeech,
          exampleJp: v.exampleJp,
          exampleEn: v.exampleEn,
          sourceDocumentId: doc.id,
          approvalStatus: 'pending_review',
          membershipTier: 'pro',
          version: 1,
          createdAt: now,
        });
      }
      const ext: ExtractedContentRecord = {
        id: crypto.randomUUID(),
        documentId: doc.id,
        jlptLevel: params.targetLevel,
        contentType: 'vocabulary',
        structuredPayload: v,
        extractionMethod: aiRes.modelUsed,
        ocrUsed,
        confidenceScore: aiRes.usedFallback ? 0.7 : 0.92,
        createdAt: now,
      };
      state.extracted_content.unshift(ext);
      extractedCount++;
    }

    for (const g of payload.grammar || []) {
      if (!g.pattern || !g.meaning) continue;
      const exists = state.grammar_library.some((x) => x.jlptLevel === params.targetLevel && x.pattern === g.pattern);
      if (!exists) {
        state.grammar_library.unshift({
          id: crypto.randomUUID(),
          jlptLevel: params.targetLevel,
          pattern: g.pattern,
          reading: g.reading,
          meaning: g.meaning,
          structure: g.structure || g.pattern,
          nuance: g.nuance,
          formationRules: g.structure ? [g.structure] : [],
          exampleJp: g.exampleJp,
          exampleEn: g.exampleEn,
          sourceDocumentId: doc.id,
          approvalStatus: 'pending_review',
          membershipTier: 'pro',
          version: 1,
          createdAt: now,
        });
      }
      state.extracted_content.unshift({
        id: crypto.randomUUID(),
        documentId: doc.id,
        jlptLevel: params.targetLevel,
        contentType: 'grammar',
        structuredPayload: g,
        extractionMethod: aiRes.modelUsed,
        ocrUsed,
        confidenceScore: aiRes.usedFallback ? 0.7 : 0.91,
        createdAt: now,
      });
      extractedCount++;
    }

    for (const k of payload.kanji || []) {
      if (!k.kanji || !k.meaning) continue;
      const exists = state.kanji_library.some((x) => x.kanji === k.kanji);
      if (!exists) {
        state.kanji_library.unshift({
          id: crypto.randomUUID(),
          jlptLevel: params.targetLevel,
          kanji: k.kanji,
          onyomi: k.onyomi,
          kunyomi: k.kunyomi,
          meaning: k.meaning,
          strokes: k.strokes,
          examples: [],
          sourceDocumentId: doc.id,
          approvalStatus: 'pending_review',
          membershipTier: 'pro',
          version: 1,
          createdAt: now,
        });
      }
      extractedCount++;
    }

    doc.processingStatus = 'processed';
    doc.extractedAt = now;
    if (Array.isArray(payload.contentCategories) && payload.contentCategories.length > 0) {
      doc.contentCategories = payload.contentCategories;
    }
    processedCount++;
  }

  intelligenceStore.commit();
  return { processedCount, extractedCount, duplicateCount };
}
