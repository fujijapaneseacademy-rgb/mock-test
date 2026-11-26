import crypto from 'crypto';
import { intelligenceStore } from '../db/intelligenceStore.js';
import { callGeminiStructured } from '../services/aiClient.js';
import { ExamTrack, IntelligenceQuestion, JLPTLevel } from '../types/intelligence.js';

interface GeneratedQuestionBatch {
  questions: {
    category: string;
    mondaiLabel: string;
    difficulty: 'foundation' | 'standard' | 'challenging' | 'mastery';
    prompt: string;
    promptFurigana?: string;
    readingPassage?: string;
    listeningScript?: string;
    audioText?: string;
    options: string[];
    correctIndex: number;
    explanation: string;
    incorrectOptionExplanations: string[];
    vocabularyMappings: string[];
    grammarMappings: string[];
    kanjiMappings: string[];
    tags: string[];
  }[];
}

/**
 * AGENT 4: ORIGINAL QUESTION GENERATION AGENT
 * Synthesizes 100% original JLPT/NAT-TEST practice questions grounded in blueprints & approved objectives.
 */
export async function runQuestionGenerationAgent(params: {
  jobId: string;
  track: ExamTrack;
  targetLevel: JLPTLevel;
  count?: number;
  categories?: string[];
}): Promise<{ draftedQuestions: IntelligenceQuestion[] }> {
  const state = intelligenceStore.getState();
  const now = new Date().toISOString();
  const count = Math.min(Math.max(params.count || 3, 1), 6);
  const categories = params.categories?.length
    ? params.categories
    : ['kanji-reading', 'vocabulary-context', 'grammar-structure'];

  const blueprints = state.jlpt_question_blueprints.filter((b) => b.jlptLevel === params.targetLevel);
  const vocabSample = state.vocabulary_library
    .filter((v) => v.jlptLevel === params.targetLevel)
    .slice(0, 8)
    .map((v) => `${v.term}(${v.reading}): ${v.meaning}`);
  const grammarSample = state.grammar_library
    .filter((g) => g.jlptLevel === params.targetLevel)
    .slice(0, 6)
    .map((g) => `${g.pattern}: ${g.meaning}`);

  const prompt = `
You are the Original Question Generation Agent at Fuji Japanese Academy.
Create ${count} 100% ORIGINAL ${params.track.toUpperCase()} ${params.targetLevel} practice questions.
NEVER reproduce official JLPT past questions or copyrighted textbook exercises.

Target Categories: ${categories.join(', ')}
Blueprints: ${JSON.stringify(blueprints.slice(0, 3))}
Verified Vocabulary Context: ${vocabSample.join('; ') || `${params.targetLevel} core vocabulary`}
Verified Grammar Context: ${grammarSample.join('; ') || `${params.targetLevel} core grammar`}

Requirements:
- Exactly 4 options per question, with 1 unambiguous correctIndex (0..3).
- Include explanation + incorrectOptionExplanations (length 4, explaining each choice).
- Include vocabularyMappings, grammarMappings, kanjiMappings.
- For reading-comprehension include readingPassage; for listening-comprehension include listeningScript and audioText.

Return strict JSON:
{
  "questions": [
    {
      "category": "grammar-structure",
      "mondaiLabel": "問題 1 (文の文法)",
      "difficulty": "standard",
      "prompt": "（　）に入れるのに最もよいものを一つ選びなさい。\\n...",
      "promptFurigana": "...",
      "options": ["opt1", "opt2", "opt3", "opt4"],
      "correctIndex": 0,
      "explanation": "...",
      "incorrectOptionExplanations": ["...", "...", "...", "..."],
      "vocabularyMappings": ["..."],
      "grammarMappings": ["..."],
      "kanjiMappings": ["..."],
      "tags": ["${params.targetLevel}"]
    }
  ]
}
`;

  const aiRes = await callGeminiStructured<GeneratedQuestionBatch>({
    agentName: 'Agent4:QuestionGenerator',
    model: 'gemini-4-hydrogen',
    prompt,
    systemInstruction:
      'Generate original, pedagogically rigorous Japanese proficiency test questions with natural Japanese and zero copyrighted material.',
    temperature: 0.45,
    jobId: params.jobId,
  });

  const rawList = aiRes.data?.questions?.length ? aiRes.data.questions : buildFallbackQuestions(params.targetLevel, count);
  const draftedQuestions: IntelligenceQuestion[] = [];

  for (const item of rawList) {
    const id = `FJ-${params.targetLevel}-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const q: IntelligenceQuestion = {
      id,
      jobId: params.jobId,
      blueprintId: blueprints[0]?.id,
      track: params.track,
      jlptLevel: params.targetLevel,
      category: item.category || 'grammar-structure',
      mondaiLabel: item.mondaiLabel || '問題 (AI Research Draft)',
      difficulty: item.difficulty || 'standard',
      prompt: item.prompt,
      promptFurigana: item.promptFurigana,
      readingPassage: item.readingPassage,
      listeningScript: item.listeningScript,
      audioText: item.audioText,
      options: Array.isArray(item.options) && item.options.length === 4 ? item.options : ['A', 'B', 'C', 'D'],
      correctIndex: typeof item.correctIndex === 'number' && item.correctIndex >= 0 && item.correctIndex <= 3 ? item.correctIndex : 0,
      explanation: item.explanation || 'Original practice item generated from verified syllabus rules.',
      incorrectOptionExplanations: item.incorrectOptionExplanations || [],
      vocabularyMappings: item.vocabularyMappings || [],
      grammarMappings: item.grammarMappings || [],
      kanjiMappings: item.kanjiMappings || [],
      sourceReferences: [
        {
          sourceName: 'Fuji Curriculum & Permitted JLPT Blueprint',
          url: 'https://www.jlpt.jp/e/samples/sampleindex.html',
          license: 'Original Academy Synthesis',
        },
      ],
      generationModel: aiRes.modelUsed,
      generatedAt: now,
      validationStatus: 'pending',
      approvalStatus: 'ai_generated',
      membershipTier: 'pro',
      version: 1,
      tags: item.tags || [params.targetLevel, 'autonomous-research'],
      createdAt: now,
      updatedAt: now,
    };

    state.question_bank.unshift(q);
    draftedQuestions.push(q);
  }

  intelligenceStore.commit();
  return { draftedQuestions };
}

function buildFallbackQuestions(level: JLPTLevel, count: number): GeneratedQuestionBatch['questions'] {
  const templates: GeneratedQuestionBatch['questions'] = [
    {
      category: 'grammar-structure',
      mondaiLabel: '問題 1 (文の文法)',
      difficulty: 'standard',
      prompt: `（　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n雨が（　）、今日のサッカーの試合は中止になりました。`,
      promptFurigana: 'あめが（　）、きょうのサッカーのしあいはちゅうしになりました。',
      options: ['降ったので', '降るのに', '降れば', '降ってから'],
      correctIndex: 0,
      explanation: '「〜ので」expresses a natural, objective cause ("because it rained, the match was cancelled").',
      incorrectOptionExplanations: [
        'Correct: 〜ので indicates objective cause/reason.',
        '〜のに means "even though", which contradicts the cancellation.',
        '〜ば is conditional ("if"), incompatible with past result になりました.',
        '〜てから means "after doing", which does not express cause here.',
      ],
      vocabularyMappings: ['試合 (しあい)', '中止 (ちゅうし)'],
      grammarMappings: ['〜ので (reason/cause)'],
      kanjiMappings: ['雨', '試合', '中止'],
      tags: [level, 'grammar', 'cause-reason'],
    },
    {
      category: 'kanji-reading',
      mondaiLabel: '問題 1 (漢字読み)',
      difficulty: 'foundation',
      prompt: `＿＿のことばの読み方として最もよいものを、１・２・３・４から一つ選びなさい。\n毎日図書館で日本語を<u>勉強</u>しています。`,
      promptFurigana: 'まいにちとしょかんでにほんごをべんきょうしています。',
      options: ['べんきょう', 'べんきゅう', 'へんきょう', 'べんぎょう'],
      correctIndex: 0,
      explanation: '勉強 is read べんきょう (benkyou), meaning "study".',
      incorrectOptionExplanations: [
        'Correct reading: べんきょう.',
        'Incorrect vowel in second kanji.',
        'Missing dakuten on べ.',
        'Incorrect dakuten on きょう.',
      ],
      vocabularyMappings: ['勉強 (べんきょう)', '図書館 (としょかん)'],
      grammarMappings: ['〜ている (habitual action)'],
      kanjiMappings: ['勉', '強'],
      tags: [level, 'kanji-reading'],
    },
  ];
  return templates.slice(0, count);
}
