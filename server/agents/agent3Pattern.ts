import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { callGeminiStructured } from '../services/aiClient.js';
import { ExamTrack, JLPTLevel, ResearchFinding, TopicIntelligenceItem } from '../types/intelligence.js';

interface PatternAnalysisResponse {
  topics: {
    topicCategory: string;
    topicName: string;
    difficultyRating: string;
    avgSolvingSeconds: number;
    distractorPatterns: string[];
    contextualNotes: string;
    coverageGapScore: number;
  }[];
  summaryReport: string;
}

/**
 * AGENT 3: JLPT PATTERN ANALYSIS AGENT
 * Analyses N5-N1 and NAT-TEST 5Q-1Q patterns, identifies coverage gaps,
 * and strictly separates observed_fact from ai_estimate.
 */
export async function runPatternAnalysisAgent(params: {
  jobId: string;
  track: ExamTrack;
  targetLevel: JLPTLevel;
}): Promise<{ topicsUpdated: number; findings: ResearchFinding[] }> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const findings: ResearchFinding[] = [];

  const existingVocabCount = state.vocabulary_library.filter((v) => v.jlptLevel === params.targetLevel).length;
  const existingGrammarCount = state.grammar_library.filter((g) => g.jlptLevel === params.targetLevel).length;
  const existingBankCount = state.question_bank.filter((q) => q.jlptLevel === params.targetLevel).length;
  const observedDocs = state.research_documents.filter((d) => d.processingStatus === 'processed').length;

  const prompt = `
You are a JLPT & NAT-TEST Examination Pattern Analyst.
Analyze curriculum coverage for ${params.track.toUpperCase()} ${params.targetLevel}.
Observed Academy Metrics:
- Processed Permitted Documents: ${observedDocs}
- Vocabulary Library Items: ${existingVocabCount}
- Grammar Library Items: ${existingGrammarCount}
- Question Bank Items: ${existingBankCount}

Do NOT claim to predict actual future exam questions. Clearly base estimates on standard ${params.targetLevel} syllabus requirements.
Return strict JSON:
{
  "topics": [
    {
      "topicCategory": "grammar-structure",
      "topicName": "Specific pattern group or skill area",
      "difficultyRating": "standard",
      "avgSolvingSeconds": 45,
      "distractorPatterns": ["Particle mismatch", "Conjugation trap"],
      "contextualNotes": "Pedagogical observation for ${params.targetLevel}",
      "coverageGapScore": 0.65
    }
  ],
  "summaryReport": "Concise 2-sentence gap analysis for ${params.targetLevel}."
}
`;

  const aiRes = await callGeminiStructured<PatternAnalysisResponse>({
    agentName: 'Agent3:PatternAnalysis',
    model: 'gemini-3.8-flash',
    prompt,
    temperature: 0.2,
    jobId: params.jobId,
  });

  const topics = aiRes.data?.topics?.length
    ? aiRes.data.topics
    : [
        {
          topicCategory: 'grammar-structure',
          topicName: `${params.targetLevel} Core Particle & Clause Connectors`,
          difficultyRating: 'standard',
          avgSolvingSeconds: 45,
          distractorPatterns: ['は vs が contrast', 'に vs で venue/destination trap'],
          contextualNotes: `Identified from syllabus baseline for ${params.targetLevel}.`,
          coverageGapScore: 0.6,
        },
        {
          topicCategory: 'vocabulary-context',
          topicName: `${params.targetLevel} Contextual Collocations & Kanji Readings`,
          difficultyRating: 'standard',
          avgSolvingSeconds: 40,
          distractorPatterns: ['Similar kanji shape trap', 'Transitive/intransitive pair'],
          contextualNotes: `High-value vocabulary expansion target for ${params.targetLevel}.`,
          coverageGapScore: 0.55,
        },
      ];

  let topicsUpdated = 0;
  for (const t of topics) {
    const existing = state.jlpt_topic_intelligence.find(
      (item) =>
        item.track === params.track &&
        item.jlptLevel === params.targetLevel &&
        item.topicCategory === t.topicCategory &&
        item.topicName === t.topicName
    );

    if (existing) {
      existing.observedDocumentCount = observedDocs;
      existing.currentAcademyCoverage = existingBankCount;
      existing.coverageGapScore = t.coverageGapScore;
      existing.distractorPatterns = t.distractorPatterns;
      existing.contextualNotes = t.contextualNotes;
      existing.isAiEstimate = !aiRes.usedFallback;
      existing.updatedAt = now;
    } else {
      const record: TopicIntelligenceItem = {
        id: crypto.randomUUID(),
        track: params.track,
        jlptLevel: params.targetLevel,
        topicCategory: t.topicCategory,
        topicName: t.topicName,
        observedDocumentCount: observedDocs,
        currentAcademyCoverage: existingBankCount,
        coverageGapScore: t.coverageGapScore,
        difficultyRating: t.difficultyRating || 'standard',
        avgSolvingSeconds: t.avgSolvingSeconds || 45,
        distractorPatterns: t.distractorPatterns || [],
        contextualNotes: t.contextualNotes || '',
        isAiEstimate: true,
        updatedAt: now,
      };
      state.jlpt_topic_intelligence.unshift(record);
    }
    topicsUpdated++;
  }

  const finding: ResearchFinding = {
    id: crypto.randomUUID(),
    jobId: params.jobId,
    jlptLevel: params.targetLevel,
    findingType: 'coverage_gap',
    title: `${params.targetLevel} Pattern & Coverage Analysis`,
    summary: aiRes.data?.summaryReport || `Analysed ${topicsUpdated} ${params.targetLevel} topic areas across ${observedDocs} observed documents.`,
    evidenceType: 'ai_estimate',
    createdAt: now,
  };
  state.research_findings.unshift(finding);
  findings.push(finding);

  intelligenceStore.commit();
  return { topicsUpdated, findings };
}
