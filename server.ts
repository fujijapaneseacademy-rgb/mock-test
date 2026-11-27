import 'dotenv/config';
import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { intelligenceRouter } from './server/routes/intelligenceRoutes.js';
import { startResearchScheduler } from './server/services/researchOrchestrator.js';
import { intelligenceStore } from './server/db/intelligenceStore.js';
import {
  getCloudflareD1Config,
  getCloudflareKvConfig,
  queryCloudflareD1,
} from './server/db/cloudflareClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

app.use(express.json({ limit: '10mb' }));
app.use('/api/intelligence', intelligenceRouter);

// Server-side GoogleGenAI client with telemetry header
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Health check endpoint
app.get('/api/health', (_req: Request, res: Response) => {
  const cfAppId = process.env.CASHFREE_APP_ID || process.env.VITE_CASHFREE_APP_ID;
  const storage = intelligenceStore.getStorageStatus();
  res.json({
    status: 'ok',
    app: 'Fuji Japanese Academy API',
    geminiConfigured: !!process.env.GEMINI_API_KEY,
    ttsConfigured: !!process.env.GOOGLE_TTS_API_KEY,
    cashfreeConfigured: !!(cfAppId && process.env.CASHFREE_SECRET_KEY),
    cashfreeAppIdConfigured: !!cfAppId,
    cashfreeMode: process.env.CASHFREE_ENV || process.env.VITE_CASHFREE_MODE || 'sandbox',
    supabaseConfigured: storage.supabaseConfigured,
    cloudflareD1Configured: storage.cloudflareD1Configured,
    cloudflareKvConfigured: storage.cloudflareKvConfigured,
    activeStorageBackend: storage.activeStorageBackend,
    lastCloudSyncAt: storage.lastCloudSyncAt,
    lastCloudSyncError: storage.lastCloudSyncError,
    cloudHydratedFrom: storage.cloudHydratedFrom,
    intelligenceEngineActive: true,
  });
});

// Real-time AI diagnostic evaluation endpoint for JLPT mock exams
app.post('/api/ai/diagnose', async (req: Request, res: Response) => {
  try {
    const {
      examTitle,
      level,
      score,
      maxScore,
      percentage,
      sectionScores,
      mcqQuestions,
      userMcqAnswers,
      openEndedQuestions,
      userOpenEndedAnswers,
    } = req.body;

    // Check if Gemini API Key is available
    if (process.env.GEMINI_API_KEY) {
      try {
        const prompt = `
You are an expert Japanese Language Proficiency Test (JLPT) Master Instructor and Chief Evaluator at "Fuji Japanese Academy".
A student just submitted a JLPT ${level} practice mock exam titled "${examTitle}".

Student Performance Summary:
- Overall Score: ${score} / ${maxScore} (${percentage}%)
- Section Scores: ${JSON.stringify(sectionScores)}

Multiple Choice Questions & Answers:
${JSON.stringify(
  (mcqQuestions || []).map((q: any) => ({
    prompt: q.prompt,
    category: q.category,
    correctOption: q.options?.[q.correctIndex],
    studentAnswer: q.options?.[userMcqAnswers?.[q.id]] || 'Unanswered',
    isCorrect: userMcqAnswers?.[q.id] === q.correctIndex,
    explanation: q.explanation,
  }))
)}

Open-Ended Japanese Writing Questions & Student Output:
${JSON.stringify(
  (openEndedQuestions || []).map((q: any) => ({
    prompt: q.prompt,
    modelAnswer: q.modelAnswer,
    studentSubmission: userOpenEndedAnswers?.[q.id] || '(No response provided)',
  }))
)}

Evaluate the student with precision, encouraging tone, and pedagogical rigor for JLPT ${level}.
Return your evaluation strictly in the following JSON structure:
{
  "overallSummary": "A concise, encouraging 2-3 sentence overview of their performance and JLPT readiness.",
  "scoreOutOf100": number between 0 and 100 representing holistic mastery,
  "grammarAnalysis": "Detailed assessment of grammar points, sentence structures, and conjunction usage at ${level}.",
  "particleMastery": "Analysis of particle precision (e.g. は/が, に/で, を, へ, より, ほど).",
  "kanjiVocabularyFeedback": "Specific feedback on vocabulary nuance, collocations, and kanji readings tested.",
  "openEndedCritique": [
    {
      "questionPrompt": "string",
      "userText": "string",
      "correction": "Natural native Japanese phrasing with corrected grammar/particles",
      "feedback": "Specific breakdown of why the correction is more natural or grammatically sound",
      "score": number between 0 and 100
    }
  ],
  "actionableSteps": [
    "3 to 4 concrete, actionable study recommendations to focus on before test day"
  ],
  "targetedPracticeDrill": [
    {
      "question": "A focused fill-in-the-blank or correction question targeting their weakest point",
      "answer": "The correct Japanese answer",
      "hint": "Brief grammatical hint"
    }
  ]
}
`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.3,
          },
        });

        if (response.text) {
          const parsed = JSON.parse(response.text);
          return res.json({ success: true, diagnostic: parsed, source: 'gemini-ai' });
        }
      } catch (geminiError: any) {
        console.warn('Gemini evaluation notice, fallback to deterministic rubric:', geminiError?.message);
      }
    }

    // Deterministic pedagogical fallback if Gemini API is offline or key unconfigured
    const openEndedCritique = (openEndedQuestions || []).map((q: any) => {
      const userText = userOpenEndedAnswers?.[q.id] || '';
      const hasContent = userText.trim().length > 3;
      return {
        questionPrompt: q.prompt,
        userText: userText || '(No submission)',
        correction: q.modelAnswer,
        feedback: hasContent
          ? `Good attempt! Ensure strict adherence to ${level} sentence ending politeness and double check particle attachments before particles like は and に.`
          : 'Please formulate a complete sentence using the requested grammar pattern to demonstrate mastery.',
        score: hasContent ? 78 : 20,
      };
    });

    const incorrectMcqs = (mcqQuestions || []).filter(
      (q: any) => userMcqAnswers?.[q.id] !== q.correctIndex
    );

    const computedPercentage =
      typeof percentage === 'number' && Number.isFinite(percentage)
        ? Math.round(percentage)
        : maxScore > 0
        ? Math.round((score / maxScore) * 100)
        : 0;

    const fallbackDiagnostic = {
      overallSummary: `You completed the JLPT ${level} Mock Examination with a scaled score of ${computedPercentage}%. ${
        computedPercentage >= 60
          ? 'Strong foundational comprehension across vocabulary and grammar! Focus on nuances to solidify your passing score.'
          : 'Consistent review of core grammar patterns and timed reading endurance will rapidly elevate your scores.'
      }`,
      scoreOutOf100: computedPercentage,
      grammarAnalysis: `Key patterns evaluated include ${level} sentence connection particles and conditional structures. ${
        incorrectMcqs.length > 0
          ? `Review items related to: ${incorrectMcqs.map((q: any) => q.category).join(', ')}.`
          : 'Excellent structural accuracy across all tested grammar patterns.'
      }`,
      particleMastery:
        'Pay special attention to nuance differences between は (topic) and が (subject identifier), as well as location markers で (action venue) vs に (existence/direction).',
      kanjiVocabularyFeedback: `Continue daily SRS flashcard reviews for JLPT ${level} core vocabulary. Practice reading kanji in full sentence context rather than isolation.`,
      openEndedCritique,
      actionableSteps: [
        `Complete 15-20 daily Spaced Repetition cards focused on ${level} vocabulary.`,
        'Review the exact explanations for missed questions in the answer key below.',
        'Practice composing 2 original Japanese sentences daily using target grammar points.',
        'Attempt another timed mock exam under strict test conditions in 5-7 days.',
      ],
      targetedPracticeDrill: [
        {
          question: `Choose the correct particle for destination/arrival: 東京（　）着きました。`,
          answer: 'に',
          hint: 'The verb 着く (to arrive) takes the particle に for the arrival point.',
        },
        {
          question: `Complete the conditional: 明日雨が（　）、出かけません。[降る - tara form]`,
          answer: '降ったら',
          hint: 'Past form + ら forms the conditional "if/when".',
        },
      ],
    };

    return res.json({
      success: true,
      diagnostic: fallbackDiagnostic,
      source: 'pedagogical-engine',
    });
  } catch (error: any) {
    console.error('Error generating diagnostic:', error);
    return res.status(500).json({ error: 'Failed to generate diagnostic feedback' });
  }
});

// Deep AI Question Research & Breakdown Endpoint for JLPT & NAT-TEST
app.post('/api/ai/research-question', async (req: Request, res: Response) => {
  try {
    const {
      track = 'jlpt',
      level = 'N3',
      prompt,
      options = [],
      correctIndex = 0,
      category = 'grammar-structure',
      explanation = '',
      userSelectedOption,
      userInquiry = '',
    } = req.body;

    const examTitle = track === 'nat_test' ? `NAT-TEST ${level}` : `JLPT ${level}`;

    if (process.env.GEMINI_API_KEY) {
      try {
        const aiPrompt = `
You are the Chief Academic Researcher and Japanese Linguistics Master at "Fuji Japanese Academy", specializing in authentic preparation for the official JLPT (Japanese-Language Proficiency Test) and NAT-TEST.

Perform an exhaustive, master-level academic research breakdown of this ${examTitle} examination question:
Question Prompt:
${prompt}

Options:
${options.map((opt: string, idx: number) => `(${idx + 1}) ${opt} ${idx === correctIndex ? '[CORRECT KEY]' : '[DISTRACTOR]'}`).join('\n')}

Standard Answer Key: Option (${correctIndex + 1}) - ${options[correctIndex]}
Baseline Explanation: ${explanation}
${userSelectedOption !== undefined ? `Student's Choice: Option (${userSelectedOption + 1}) - ${options[userSelectedOption]}` : ''}
${userInquiry ? `Student's Specific Inquiry: "${userInquiry}"` : ''}

Provide a deep pedagogical breakdown in strict JSON format:
{
  "grammarRule": {
    "name": "Target grammar or vocabulary pattern (e.g. 〜わけにはいかない, 〜によって)",
    "formationFormula": "Exact structural connection rule (e.g. 動詞辞書形 + わけにはいかない)",
    "englishMeaning": "Clear, nuanced English translation of the core rule",
    "nuanceContrast": "Detailed distinction explaining how this differs from similar grammar patterns",
    "examFrequency": "High / Medium / Essential for ${examTitle}"
  },
  "syntaxBreakdown": [
    {
      "token": "Japanese segment or particle",
      "role": "Grammatical role (e.g., Topic Marker, Causative verb, Adverbial clause)",
      "detail": "Why this specific form is required here"
    }
  ],
  "distractorAnalysis": [
    {
      "optionIndex": number (0 to 3),
      "optionText": "text",
      "isCorrect": boolean,
      "whyWrongOrRight": "Detailed linguistic reason why this option is correct or false",
      "learnerTrap": "The exact trap the test creators set (e.g., Confusing similar sounding particles, misuse of transitive verb)"
    }
  ],
  "particleNuance": "Crucial notes on particle usage in this question",
  "examClearingTip": "Strategic rule of thumb to immediately spot and solve this question type under timed exam pressure",
  "variationExercise": {
    "prompt": "A brand new authentic ${examTitle} practice question testing the EXACT same pattern",
    "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
    "correctIndex": number (0 to 3),
    "explanation": "Brief explanation of the correct choice"
  }
}
`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: aiPrompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.2,
          },
        });

        if (response.text) {
          const parsed = JSON.parse(response.text);
          return res.json({ success: true, research: parsed, source: 'gemini-ai' });
        }
      } catch (geminiError: any) {
        console.warn('Gemini research question notice, falling back:', geminiError?.message);
      }
    }

    // Deterministic fallback response with high academic fidelity
    const fallbackDistractorAnalysis = options.map((opt: string, idx: number) => ({
      optionIndex: idx,
      optionText: opt,
      isCorrect: idx === correctIndex,
      whyWrongOrRight:
        idx === correctIndex
          ? `Correct answer. Conforms directly to the standard ${level} grammatical requirement and natural idiomatic Japanese.`
          : `Distractor option. Does not satisfy the grammatical requirement or contextual collocation demanded by the sentence predicate.`,
      learnerTrap:
        idx === correctIndex
          ? 'Primary target pattern'
          : 'Plausible distractor testing common English-to-Japanese false equivalence or particle mismatch.',
    }));

    const fallbackResearch = {
      grammarRule: {
        name: `${level} Core Pattern Analysis`,
        formationFormula: 'Standard Sentence Structure + Target Marker',
        englishMeaning: explanation || 'Essential pattern for Japanese fluency and test clearance.',
        nuanceContrast: `Crucial for passing ${examTitle}. Tests the ability to discern precise semantic nuances under exam timing.`,
        examFrequency: `High - Frequently featured in official ${examTitle} papers`,
      },
      syntaxBreakdown: [
        {
          token: options[correctIndex] || 'Key term',
          role: 'Core Grammatical Operator',
          detail: 'Connects the preceding clause with the target predicate appropriately.',
        },
      ],
      distractorAnalysis: fallbackDistractorAnalysis,
      particleNuance: 'Always verify particle agreement with the sentence main verb or copula before selecting your final answer.',
      examClearingTip: `Read the entire sentence up to the ending verb. On ${examTitle}, the final predicate dictates 90% of particle and grammatical choices.`,
      variationExercise: {
        prompt: `【練習問題】（　）に入れるのに最もよいものを一つ選びなさい。\nこの仕事は明日までに（　）なりません。`,
        options: ['終わらせなければ', '終わって', '終われば', '終わるように'],
        correctIndex: 0,
        explanation: '〜なければならない expresses strict obligation ("must finish").',
      },
    };

    return res.json({ success: true, research: fallbackResearch, source: 'pedagogical-engine' });
  } catch (error: any) {
    console.error('Error in question research:', error);
    return res.status(500).json({ error: 'Failed to complete question research' });
  }
});

// Dynamic Variation Generator for Question Mastery
app.post('/api/ai/generate-variation', async (req: Request, res: Response) => {
  try {
    const { track = 'jlpt', level = 'N3', grammarPoint = '', promptText = '' } = req.body;
    const examTitle = track === 'nat_test' ? `NAT-TEST ${level}` : `JLPT ${level}`;

    if (process.env.GEMINI_API_KEY) {
      try {
        const genPrompt = `
Generate an authentic, official-style ${examTitle} multiple-choice question testing: "${grammarPoint || promptText}".
Follow official Japanese test booklet conventions.

Return strictly in JSON:
{
  "prompt": "Japanese sentence with （　） or underlined word",
  "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
  "correctIndex": number (0 to 3),
  "englishTranslation": "Full English translation of the correct sentence",
  "explanation": "Precise grammatical explanation of why this answer is correct and why other choices fail",
  "romaji": "Romaji reading of the sentence"
}
`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: genPrompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.4,
          },
        });

        if (response.text) {
          const parsed = JSON.parse(response.text);
          return res.json({ success: true, variation: parsed, source: 'gemini-ai' });
        }
      } catch (err: any) {
        console.warn('Gemini variation fallback:', err?.message);
      }
    }

    // Fallback variation
    return res.json({
      success: true,
      variation: {
        prompt: `（　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n田中さんは日本語がとても上手（　）、英語も流暢に話せます。`,
        options: ['だけでなく', 'だけで', 'だけなら', 'だけでは'],
        correctIndex: 0,
        englishTranslation: 'Not only is Mr. Tanaka very good at Japanese, but he can also speak English fluently.',
        explanation: '〜だけでなく expresses "not only... but also...".',
        romaji: 'Tanaka-san wa nihongo ga totemo jouzu dake de naku, eigo mo ryuuchou ni hanasemasu.',
      },
      source: 'pedagogical-engine',
    });
  } catch (error: any) {
    console.error('Error generating variation:', error);
    return res.status(500).json({ error: 'Failed to generate variation drill' });
  }
});

// Dedicated Gemini Question Generator Endpoint for JLPT N5-N1 Question Bank
app.post('/api/ai/generate-questions', async (req: Request, res: Response) => {
  try {
    const {
      level = 'N5',
      category = 'vocabulary-context',
      count = 3,
      topic = 'everyday life and studies',
      difficulty = 'standard',
    } = req.body;

    const requestedCount = Math.min(Math.max(parseInt(count as any, 10) || 1, 1), 10);

    if (process.env.GEMINI_API_KEY) {
      try {
        const generationPrompt = `
You are an expert test creator for the Japanese Language Proficiency Test (JLPT) at "Fuji Japanese Academy".
Create ${requestedCount} authentic JLPT ${level} exam questions for the category: "${category}".
Topic focus: "${topic}". Difficulty profile: "${difficulty}".

Category Guidelines:
- kanji-reading: Mondai 1 style. A sentence with one underlined kanji word, testing the correct kana reading.
- vocabulary-context: Mondai 2/3 style. A sentence with a blank （　）, testing appropriate word choice in context.
- grammar-structure: Mondai 1/2 style. Sentence structure, particle selection, or sentence reordering （ ★ ）.
- reading-comprehension: A short or medium Japanese passage (150-300 characters for N5/N4, 300-500 for N3/N2/N1) followed by a comprehension question.
- listening-comprehension: A complete natural Japanese dialogue transcript/script between two speakers, situational setup, and audio dialogue prompt.

Strict Requirements:
1. Provide exactly 4 plausible choices for each question.
2. Only one unambiguously correct choice. The 3 distractors must represent realistic learner traps (particle mixups, similar kanji, false cognates, wrong register).
3. Provide full pedagogical explanation and breakdown.
4. Level-appropriate vocabulary and grammar:
   - N5: Basic vocabulary, kana heavy or basic kanji.
   - N4: Daily conversation, basic te-forms, passive/potential intro.
   - N3: Intermediate transitions, business casual, abstract concepts.
   - N2/N1: Advanced discourse, formal honorifics, nuanced newspaper/essay prose.

Return strictly a JSON array of objects with the following schema:
[
  {
    "mondaiLabel": "e.g. 問題1 (漢字読み) or 問題2 (文脈規定)",
    "prompt": "Japanese question prompt",
    "promptFurigana": "Optional furigana guide in format 漢字[かんじ]",
    "readingPassage": "Passage text if reading comprehension, otherwise null",
    "listeningScript": "Full spoken dialogue script if listening, otherwise null",
    "audioText": "Clean text for native speech synthesizer audio playback",
    "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
    "correctIndex": 0,
    "explanation": "Detailed explanation of why this answer is correct and why each distractor fails",
    "points": 2,
    "rubricFocus": "Grammar pattern, particle, or vocabulary tested",
    "tags": ["JLPT_${level}", "${category}", "AI_Generated"],
    "researchData": {
      "grammarPoint": "Target point tested",
      "grammarFormula": "Structural rule",
      "englishExplanation": "Clear English summary",
      "translation": "Full sentence translation",
      "distractorAnalysis": [
        {
          "optionIndex": 0,
          "optionText": "text",
          "isCorrect": true,
          "explanation": "Why correct",
          "trapType": "Correct pattern"
        },
        {
          "optionIndex": 1,
          "optionText": "text",
          "isCorrect": false,
          "explanation": "Why incorrect",
          "trapType": "Common learner mistake"
        },
        {
          "optionIndex": 2,
          "optionText": "text",
          "isCorrect": false,
          "explanation": "Why incorrect",
          "trapType": "Wrong particle agreement"
        },
        {
          "optionIndex": 3,
          "optionText": "text",
          "isCorrect": false,
          "explanation": "Why incorrect",
          "trapType": "Semantic mismatch"
        }
      ]
    }
  }
]
`;

        const response = await ai.models.generateContent({
          model: 'gemini-3.8-flash',
          contents: generationPrompt,
          config: {
            responseMimeType: 'application/json',
            temperature: 0.35,
          },
        });

        if (response.text) {
          const generatedItems = JSON.parse(response.text);
          const timestamp = new Date().toISOString();
          
          // Map to QuestionBankItem format with unique Fuji IDs
          const questionsWithIds = (Array.isArray(generatedItems) ? generatedItems : [generatedItems]).map(
            (item: any, idx: number) => {
              const catCode = category.includes('kanji')
                ? 'K'
                : category.includes('vocab')
                ? 'V'
                : category.includes('grammar')
                ? 'G'
                : category.includes('reading')
                ? 'R'
                : 'L';
              const randSuffix = Math.floor(1000 + Math.random() * 9000);
              const customId = `FJ-${level}-${catCode}-${randSuffix}`;

              return {
                id: customId,
                level,
                category,
                mondaiLabel: item.mondaiLabel || `問題 (${category})`,
                prompt: item.prompt,
                promptFurigana: item.promptFurigana || '',
                readingPassage: item.readingPassage || undefined,
                listeningScript: item.listeningScript || undefined,
                audioText: item.audioText || item.listeningScript || item.prompt,
                options: item.options || ['A', 'B', 'C', 'D'],
                correctIndex: typeof item.correctIndex === 'number' ? item.correctIndex : 0,
                explanation: item.explanation || 'Official JLPT Answer Key',
                points: item.points || 2,
                rubricFocus: item.rubricFocus || `${level} Proficiency Core`,
                approvalStatus: 'ai_generated',
                author: 'Gemini 3.8 Flash AI Generator',
                reviewerNotes: 'Generated via Fuji AI Generator. Pending academic review.',
                version: 1,
                tags: item.tags || [level, category, 'AI-Generated'],
                createdAt: timestamp,
                researchData: item.researchData,
              };
            }
          );

          return res.json({
            success: true,
            questions: questionsWithIds,
            source: 'gemini-3.8-flash',
          });
        }
      } catch (err: any) {
        console.warn('Gemini question generator notice, falling back:', err?.message);
      }
    }

    // High quality deterministic fallback generation
    const catCode = category.includes('kanji') ? 'K' : category.includes('vocab') ? 'V' : 'G';
    const fallbackList = Array.from({ length: requestedCount }).map((_, i) => {
      const randSuffix = Math.floor(1000 + Math.random() * 9000 + i);
      const isKanji = category === 'kanji-reading';
      const isGrammar = category === 'grammar-structure';

      const prompt = isKanji
        ? `【問題】下線（__）の言葉の読み方として最もよいものを、１・２・３・４から一つ選びなさい。\n毎朝、公園を__散歩__するのが私の習慣です。`
        : isGrammar
        ? `【問題】（　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n図書館では静かに（　）いけません。`
        : `【問題】（　）に入れるのに最もよいものを、１・２・３・４から一つ選びなさい。\n昨日買った傘を電車の中に（　）しまいました。`;

      const options = isKanji
        ? ['さんぽ', 'さんぼ', 'ざんぽ', 'しょうほ']
        : isGrammar
        ? ['しなければ', 'しても', 'しなくては', 'しては']
        : ['忘れて', '落として', 'なくして', '置いて'];

      const correctIndex = isKanji ? 0 : isGrammar ? 3 : 0;
      const explanation = isKanji
        ? '「散歩」は「さんぽ」と読みます。散（さん）＋歩（ぽ：半濁音化）。'
        : isGrammar
        ? '「〜てはいけない」は禁止（Prohibition）を表す文法です。「静かにしなければいけない」ではなく「静かにしてはいけない」は誤用になるため、「しては」が正解です。'
        : '「電車の中に傘を忘れる」（to leave an umbrella behind by mistake）が最も自然なコロケーションです。';

      return {
        id: `FJ-${level}-${catCode}-${randSuffix}`,
        level,
        category,
        mondaiLabel: isKanji ? '問題 1 (漢字読み)' : isGrammar ? '問題 2 (文法形式)' : '問題 3 (文脈規定)',
        prompt,
        options,
        correctIndex,
        explanation,
        points: 2,
        rubricFocus: `${level} Standard Question Bank Item`,
        approvalStatus: 'ai_generated',
        author: 'Fuji Academic Generator',
        reviewerNotes: 'Generated algorithmically. Ready for teacher review.',
        version: 1,
        tags: [level, category, 'Pedagogical-Engine'],
        createdAt: new Date().toISOString(),
        audioText: prompt.replace(/【.*?】/, '').replace(/\n/, ' '),
        researchData: {
          grammarPoint: isGrammar ? '〜てはいけない' : '漢字・語彙の文脈規定',
          grammarFormula: '動詞テ形 ＋ はいけない',
          englishMeaning: isGrammar ? 'Must not do (prohibition)' : 'Contextual vocabulary use',
          translation: isKanji
            ? 'Taking a walk in the park every morning is my habit.'
            : isGrammar
            ? 'You must not be loud in the library.'
            : 'I accidentally left the umbrella I bought yesterday on the train.',
          distractorAnalysis: options.map((opt, oIdx) => ({
            optionIndex: oIdx,
            optionText: opt,
            isCorrect: oIdx === correctIndex,
            explanation: oIdx === correctIndex ? 'Correct contextual match' : 'Distractor choice testing phonetics/rules',
            trapType: oIdx === correctIndex ? 'Target key' : 'Phonetic or grammar distractor',
          })),
        },
      };
    });

    return res.json({
      success: true,
      questions: fallbackList,
      source: 'pedagogical-engine',
    });
  } catch (error: any) {
    console.error('Error generating questions:', error);
    return res.status(500).json({ error: 'Failed to generate questions' });
  }
});

// Full JLPT N5-N1 Mock Exam Generator (Past JLPT Archive style + Mixed MCQ & Open-Ended + Study Materials Integration)
app.post('/api/ai/generate-mock-exam', async (req: Request, res: Response) => {
  try {
    const {
      level = 'N5',
      pastExamEra = 'Multi-Year Past JLPT Benchmark',
      mcqCount = 6,
      openEndedCount = 2,
      focusCategories = ['kanji-reading', 'vocabulary-context', 'grammar-structure', 'reading-comprehension'],
      topicTheme = 'Comprehensive Official Readiness',
      pinnedStudyPatterns = [],
      pinnedKanji = [],
    } = req.body;

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured on the server. Add your key in Settings > Secrets, or build an exam directly from the Past JLPT Archive.',
      });
    }

    const safeMcqCount = Math.min(Math.max(parseInt(String(mcqCount), 10) || 6, 2), 12);
    const safeOpenEndedCount = Math.min(Math.max(parseInt(String(openEndedCount), 10) || 1, 1), 4);

    const levelGuidelines: Record<string, string> = {
      N5: 'JLPT N5 (Beginner A1): ~100 basic kanji, ~800 core vocab, particles は/が/を/に/で/へ, polite ます/です forms, て-form requests/sequences, short everyday passages.',
      N4: 'JLPT N4 (Elementary A2): ~300 kanji, ~1500 vocab, transitive/intransitive verb pairs, conditionals (たら/ば/と/なら), giving/receiving (あげる/くれる/もらう), passive/potential, basic keigo.',
      N3: 'JLPT N3 (Intermediate B1/B2): ~650 kanji, ~3750 vocab, epistemic nuances (わけがない/わけではない/はずだ), causative/passive, contrast connectors (に対して/によって/うちに), short essays & notices.',
      N2: 'JLPT N2 (Pre-Advanced B2/C1): ~1000 kanji, ~6000 vocab, formal written grammar (に際して/にほかならない/次第/かねない), business keigo (尊敬語・謙譲語), newspaper editorials & comparative arguments.',
      N1: 'JLPT N1 (Mastery C1/C2): ~2000 kanji, ~10000 vocab, classical literary residues (ざるを得ない/を余儀なくされる/極まりない/をおいて他にない), abstract philosophical/societal critiques.',
    };

    const promptText = `
You are the Chief JLPT Examination Architect at Fuji Japanese Academy.
Generate a complete, authentic JLPT ${level} Mock Examination modeled closely on official previous JLPT exams (${pastExamEra}).

Level Specification:
${levelGuidelines[level] || levelGuidelines.N5}

Exam Blueprint Requirements:
1. Total Multiple-Choice Questions (MCQs): Generate exactly ${safeMcqCount} MCQs distributed across these selected skill categories: ${(focusCategories as string[]).join(', ')}.
   - Model each MCQ after classic past JLPT exam 問題 (e.g., 問題1 漢字読み, 問題2 文脈規定, 問題4 言い換え類義, 文の組み立て ★, 読解, 聴解).
   - Every MCQ must have exactly 4 plausible choices and a single unambiguous correctIndex (0..3).
   - For reading-comprehension questions, include a self-contained Japanese passage in "readingPassage".
   - For listening-comprehension questions, include a realistic Japanese dialogue in "listeningScript" and clean speakable text in "audioText".
   - Include full "researchData" with grammarPoint, grammarFormula, englishExplanation, translation, officialRuleReference (citing the past JLPT style/year pattern), and distractorAnalysis for all 4 options.
2. Total Open-Ended Questions: Generate exactly ${safeOpenEndedCount} open-ended Japanese writing/production questions tailored to JLPT ${level}.
   - Each open-ended question must challenge the student to compose natural Japanese sentences/paragraphs using target ${level} grammar or kanji, include a comprehensive "modelAnswer" in natural Japanese, and specify "rubricFocus" and "explanation".
3. Integrated Study Materials Focus:
   - Topic / Theme: "${topicTheme}"
   - Target Grammar Patterns to weave into questions/prompts where natural: ${
     Array.isArray(pinnedStudyPatterns) && pinnedStudyPatterns.length > 0
       ? pinnedStudyPatterns.join(', ')
       : `High-yield JLPT ${level} core grammar`
   }
   - Target Kanji to test where natural: ${
     Array.isArray(pinnedKanji) && pinnedKanji.length > 0
       ? pinnedKanji.join(', ')
       : `High-yield JLPT ${level} kanji`
   }
4. Organize the exam into authentic JLPT sections:
   - Section 1 (s1): Language Knowledge — Vocabulary, Kanji & Grammar (言語知識（文字・語彙・文法）)
   - Section 2 (s2): Reading & Listening Comprehension (読解・聴解) (or combined Language Knowledge / Reading if reading/listening MCQs are selected; ensure every section has at least 1 question!)
   - Section 3 (s3): Open-Ended Applied Production (記述・実践応用（AI個別添削）) containing the open-ended writing prompts.
`;

    const generateWithRetry = async () => {
      const delays = [0, 800, 1800];
      let lastErr: any;
      for (let attempt = 0; attempt < delays.length; attempt++) {
        if (delays[attempt] > 0) {
          await new Promise((r) => setTimeout(r, delays[attempt]));
        }
        try {
          return await ai.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents: promptText,
            config: {
              systemInstruction:
                'You create authentic Japanese Language Proficiency Test (JLPT) N5-N1 mock examinations grounded in historical JLPT exam structures and level-accurate Japanese linguistics.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  subtitle: { type: Type.STRING },
                  yearReference: { type: Type.STRING },
                  durationMinutes: { type: Type.INTEGER },
                  sections: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        japaneseTitle: { type: Type.STRING },
                        description: { type: Type.STRING },
                        questions: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              type: { type: Type.STRING },
                              mondaiLabel: { type: Type.STRING },
                              category: { type: Type.STRING },
                              prompt: { type: Type.STRING },
                              promptFurigana: { type: Type.STRING },
                              readingPassage: { type: Type.STRING },
                              listeningScript: { type: Type.STRING },
                              audioText: { type: Type.STRING },
                              options: {
                                type: Type.ARRAY,
                                items: { type: Type.STRING },
                              },
                              correctIndex: { type: Type.INTEGER },
                              modelAnswer: { type: Type.STRING },
                              explanation: { type: Type.STRING },
                              rubricFocus: { type: Type.STRING },
                              researchData: {
                                type: Type.OBJECT,
                                properties: {
                                  grammarPoint: { type: Type.STRING },
                                  grammarFormula: { type: Type.STRING },
                                  englishExplanation: { type: Type.STRING },
                                  translation: { type: Type.STRING },
                                  officialRuleReference: { type: Type.STRING },
                                  commonPitfall: { type: Type.STRING },
                                  distractorAnalysis: {
                                    type: Type.ARRAY,
                                    items: {
                                      type: Type.OBJECT,
                                      properties: {
                                        optionIndex: { type: Type.INTEGER },
                                        optionText: { type: Type.STRING },
                                        isCorrect: { type: Type.BOOLEAN },
                                        explanation: { type: Type.STRING },
                                        trapType: { type: Type.STRING },
                                      },
                                    },
                                  },
                                },
                              },
                            },
                            required: ['type', 'category', 'prompt', 'explanation'],
                          },
                        },
                      },
                      required: ['title', 'japaneseTitle', 'description', 'questions'],
                    },
                  },
                },
                required: ['title', 'subtitle', 'yearReference', 'durationMinutes', 'sections'],
              },
            },
          });
        } catch (err: any) {
          lastErr = err;
          const code = err?.status || err?.code;
          if (code !== 503 && code !== 429) {
            throw err;
          }
        }
      }
      throw lastErr;
    };

    const response = await generateWithRetry();

    if (!response.text) {
      return res.status(502).json({ error: 'Gemini returned an empty exam payload. Please try again.' });
    }

    const parsed = JSON.parse(response.text);
    return res.json({
      success: true,
      generatedExam: parsed,
      source: 'gemini-4-hydrogen',
    });
  } catch (error: any) {
    console.error('Error generating JLPT mock exam:', error);
    const status = error?.status || 500;
    let cleanMessage =
      'Failed to generate JLPT mock exam via Gemini AI. You can retry or use the Instant Archive Builder below.';
    if (typeof error?.message === 'string') {
      try {
        const inner = JSON.parse(error.message);
        cleanMessage = inner?.error?.message || error.message;
      } catch {
        cleanMessage = error.message;
      }
    }
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error: cleanMessage,
    });
  }
});

// Cashfree payment gateway integration (uses real Cashfree API when credentials are configured, else sandbox simulation)
const getCashfreeMode = () =>
  process.env.CASHFREE_ENV || process.env.VITE_CASHFREE_MODE || 'sandbox';

const getCashfreeBaseUrl = () =>
  getCashfreeMode() === 'production'
    ? 'https://api.cashfree.com/pg'
    : 'https://sandbox.cashfree.com/pg';

app.post('/api/cashfree/create-order', async (req: Request, res: Response) => {
  const { planId, amount, currency = 'INR', customerEmail, customerPhone } = req.body;
  const orderId = `FUJI_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const appId = process.env.CASHFREE_APP_ID || process.env.VITE_CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;

  if (appId && secretKey) {
    try {
      const cfRes = await fetch(`${getCashfreeBaseUrl()}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01',
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: Number(amount) || 2999,
          order_currency: currency,
          customer_details: {
            customer_id: `CUST_${Date.now()}`,
            customer_email: customerEmail || 'student@fujiacademy.jp',
            customer_phone: customerPhone || '9876543210',
          },
          order_note: `Fuji Japanese Academy - ${planId || 'pro'}`,
        }),
      });

      const cfData = (await cfRes.json()) as Record<string, unknown>;
      if (!cfRes.ok) {
        return res.status(cfRes.status).json({
          success: false,
          error: (cfData.message as string) || 'Cashfree order creation failed',
          details: cfData,
        });
      }

      return res.json({
        success: true,
        orderId: (cfData.order_id as string) || orderId,
        paymentSessionId: cfData.payment_session_id,
        orderAmount: cfData.order_amount ?? amount,
        currency: cfData.order_currency ?? currency,
        sandboxMode: getCashfreeMode() !== 'production',
        gatewayProvider: 'Cashfree Payments',
        trialPeriodDays: 14,
      });
    } catch (err) {
      console.error('Cashfree create-order error:', err);
      return res.status(500).json({ success: false, error: 'Failed to reach Cashfree API' });
    }
  }

  // Fallback simulation when credentials are not configured
  return res.json({
    success: true,
    orderId,
    orderAmount: amount || 2999,
    currency,
    customerDetails: {
      customerId: `CUST_${Date.now()}`,
      customerEmail: customerEmail || 'student@fujiacademy.jp',
      customerPhone: customerPhone || '9876543210',
    },
    sandboxMode: true,
    gatewayProvider: 'Cashfree Payments (Simulation)',
    paymentLink: `https://sandbox.cashfree.com/pg/orders/${orderId}`,
    trialPeriodDays: 14,
  });
});

app.post('/api/cashfree/verify', async (req: Request, res: Response) => {
  const { orderId, paymentStatus } = req.body;
  const appId = process.env.CASHFREE_APP_ID || process.env.VITE_CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;

  if (appId && secretKey && orderId) {
    try {
      const cfRes = await fetch(`${getCashfreeBaseUrl()}/orders/${encodeURIComponent(orderId)}`, {
        method: 'GET',
        headers: {
          'x-client-id': appId,
          'x-client-secret': secretKey,
          'x-api-version': '2023-08-01',
        },
      });
      const cfData = (await cfRes.json()) as { order_status?: string };
      const isPaid = cfData.order_status === 'PAID';
      return res.status(cfRes.ok ? 200 : cfRes.status).json({
        success: isPaid,
        orderId,
        verified: isPaid,
        status: cfData.order_status || 'UNKNOWN',
        subscriptionExpiresAt: isPaid
          ? new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
          : null,
        message: isPaid
          ? 'Subscription successfully verified and activated via Cashfree'
          : `Order status is ${cfData.order_status || 'PENDING'}`,
      });
    } catch (err) {
      console.error('Cashfree verify error:', err);
      return res.status(500).json({ success: false, verified: false, error: 'Cashfree verification failed' });
    }
  }

  return res.json({
    success: true,
    orderId,
    verified: true,
    status: paymentStatus || 'SUCCESS',
    subscriptionExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString(),
    message: 'Subscription successfully activated for Fuji Japanese Academy Pro (Simulation)',
  });
});

// Multi-Speaker Native Japanese TTS via Google Cloud Chirp 3 HD (with disk cache)
const TTS_VOICE_MAP: Record<string, string> = {
  narrator: 'ja-JP-Chirp3-HD-Leda',
  female: 'ja-JP-Chirp3-HD-Aoede',
  male: 'ja-JP-Chirp3-HD-Charon',
  male2: 'ja-JP-Chirp3-HD-Fenrir',
};

app.post('/api/tts', async (req: Request, res: Response) => {
  const apiKey = process.env.GOOGLE_TTS_API_KEY;
  if (!apiKey) {
    return res.json({
      fallback: true,
      message: 'GOOGLE_TTS_API_KEY is not configured. Using browser speech synthesis.',
    });
  }

  const { text, speed = 1.0, speaker = 'narrator' } = req.body as {
    text?: string;
    speed?: number;
    speaker?: string;
  };

  if (!text || typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'Text is required for TTS synthesis.' });
  }

  const voiceName = TTS_VOICE_MAP[speaker] || TTS_VOICE_MAP.narrator;
  const clampedSpeed = Math.min(2.0, Math.max(0.5, Number(speed) || 1.0));
  const cleanText = text.trim();

  const cacheDir = path.resolve(__dirname, 'cache', 'tts');
  const hash = crypto
    .createHash('sha256')
    .update(`${voiceName}|${clampedSpeed}|${cleanText}`)
    .digest('hex');
  const cacheFile = path.join(cacheDir, `${hash}.mp3`);

  try {
    if (fs.existsSync(cacheFile)) {
      const cachedBuffer = fs.readFileSync(cacheFile);
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-TTS-Cache', 'HIT');
      return res.send(cachedBuffer);
    }

    const ttsResponse = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: { text: cleanText },
          voice: {
            languageCode: 'ja-JP',
            name: voiceName,
          },
          audioConfig: {
            audioEncoding: 'MP3',
            speakingRate: clampedSpeed,
          },
        }),
      }
    );

    if (!ttsResponse.ok) {
      const errBody = await ttsResponse.text();
      console.error('Google TTS API error:', ttsResponse.status, errBody);
      return res.status(502).json({ error: 'Google Cloud TTS synthesis failed.' });
    }

    const data = (await ttsResponse.json()) as { audioContent?: string };
    if (!data.audioContent) {
      return res.status(502).json({ error: 'No audioContent returned from Google Cloud TTS.' });
    }

    const audioBuffer = Buffer.from(data.audioContent, 'base64');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(cacheFile, audioBuffer);

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('X-TTS-Cache', 'MISS');
    return res.send(audioBuffer);
  } catch (err) {
    console.error('TTS synthesis exception:', err);
    return res.status(500).json({ error: 'Internal TTS error.' });
  }
});

// AI Speaking & Keigo Feedback Endpoint
app.post('/api/ai/speaking-feedback', async (req: Request, res: Response) => {
  const {
    scenarioTitle = 'Japanese Conversation',
    promptJp = '',
    targetPhrases = [],
    studentResponse = '',
    level = 'N4',
  } = req.body as {
    scenarioTitle?: string;
    promptJp?: string;
    targetPhrases?: string[];
    studentResponse?: string;
    level?: string;
  };

  if (!studentResponse.trim()) {
    return res.status(400).json({ error: 'studentResponse is required.' });
  }

  const buildFallback = () => ({
    score: 82,
    naturalness: 'Good effort! Your response communicates the core intent clearly.',
    grammarFeedback: `For ${level} level in "${scenarioTitle}", ensure verb endings match the politeness register of your listener.`,
    particleNotes: 'Double-check topic/subject particles (は vs が) and destination/location particles (に vs で).',
    keigoCheck: 'Use です/ます (Teineigo) for standard workplace standups and ございます/いたします (Keigo) for external clients.',
    improvedNativeResponse: targetPhrases[0] || promptJp || studentResponse,
    source: 'offline-fallback',
  });

  if (!process.env.GEMINI_API_KEY) {
    return res.json(buildFallback());
  }

  try {
    const prompt = `You are a native Japanese corporate & JLPT speaking coach at Fuji Japanese Academy.
Scenario: ${scenarioTitle} (Target Level: ${level})
Interviewer/Partner Prompt: ${promptJp}
Suggested Target Phrases: ${JSON.stringify(targetPhrases)}
Student Spoken/Typed Response: ${studentResponse}

Evaluate the student's response on grammar, particles, and Keigo/politeness.
Return strict JSON matching this schema:
{
  "score": number (0-100),
  "naturalness": "1-2 sentence assessment of natural phrasing",
  "grammarFeedback": "Specific grammar and conjugation feedback",
  "particleNotes": "Specific particle usage feedback",
  "keigoCheck": "Assessment of politeness / Keigo register for this scenario",
  "improvedNativeResponse": "Natural native Japanese version of what the student should say"
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json({
      score: typeof parsed.score === 'number' ? parsed.score : 85,
      naturalness: parsed.naturalness || 'Clear and polite response.',
      grammarFeedback: parsed.grammarFeedback || 'Grammar structure is sound.',
      particleNotes: parsed.particleNotes || 'Particles are appropriately placed.',
      keigoCheck: parsed.keigoCheck || 'Appropriate politeness level.',
      improvedNativeResponse: parsed.improvedNativeResponse || studentResponse,
      source: 'gemini-2.5-flash',
    });
  } catch (err) {
    console.warn('Speaking feedback fallback triggered:', err);
    return res.json(buildFallback());
  }
});

// Sentence Deconstructor / "Particle X-Ray" Endpoint
app.post('/api/ai/deconstruct', async (req: Request, res: Response) => {
  const { sentence = '' } = req.body as { sentence?: string };
  if (!sentence.trim()) {
    return res.status(400).json({ error: 'sentence is required.' });
  }

  const buildFallback = () => {
    const particles = new Set(['は', 'が', 'を', 'に', 'で', 'へ', 'と', 'から', 'まで', 'より', 'も', 'の', 'か', 'ね', 'よ']);
    const chars = Array.from(sentence.trim());
    const tokens: Array<{
      word: string;
      reading: string;
      romaji: string;
      partOfSpeech: string;
      particleRole: string;
      conjugationNote: string;
    }> = [];
    let buffer = '';
    for (const ch of chars) {
      if (particles.has(ch)) {
        if (buffer) {
          tokens.push({
            word: buffer,
            reading: buffer,
            romaji: '-',
            partOfSpeech: 'Content Phrase',
            particleRole: 'Core lexical unit',
            conjugationNote: 'Base/inflected phrase',
          });
          buffer = '';
        }
        tokens.push({
          word: ch,
          reading: ch,
          romaji: '-',
          partOfSpeech: 'Particle (助詞)',
          particleRole: `Marks grammatical relation (${ch})`,
          conjugationNote: 'Invariable particle',
        });
      } else {
        buffer += ch;
      }
    }
    if (buffer) {
      tokens.push({
        word: buffer,
        reading: buffer,
        romaji: '-',
        partOfSpeech: 'Predicate / Phrase',
        particleRole: 'Sentence-final predicate or clause',
        conjugationNote: 'Check verb/adjective ending',
      });
    }
    return {
      sentence: sentence.trim(),
      englishTranslation: 'Configure GEMINI_API_KEY for full neural translation and morphological breakdown.',
      grammarSummary: 'Heuristic particle segmentation (offline mode).',
      tokens,
      source: 'offline-fallback',
    };
  };

  if (!process.env.GEMINI_API_KEY) {
    return res.json(buildFallback());
  }

  try {
    const prompt = `You are a Japanese linguistics expert. Deconstruct this Japanese sentence for a JLPT learner ("Particle X-Ray"):
Sentence: "${sentence.trim()}"

Return strict JSON:
{
  "sentence": "original sentence",
  "englishTranslation": "natural English translation",
  "grammarSummary": "concise 1-2 sentence explanation of sentence structure and key grammar pattern",
  "tokens": [
    {
      "word": "surface token",
      "reading": "hiragana/katakana reading",
      "romaji": "romaji",
      "partOfSpeech": "Noun | Verb | Adjective | Particle | Auxiliary | Adverb | Conjunction",
      "particleRole": "If particle, explain exact grammatical role; otherwise brief meaning",
      "conjugationNote": "Verb/adjective conjugation form (e.g. Te-form, Potential, Polite Past) or '-' if not applicable"
    }
  ]
}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });

    const parsed = JSON.parse(response.text || '{}');
    return res.json({
      sentence: parsed.sentence || sentence.trim(),
      englishTranslation: parsed.englishTranslation || '',
      grammarSummary: parsed.grammarSummary || '',
      tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
      source: 'gemini-2.5-flash',
    });
  } catch (err) {
    console.warn('Sentence deconstruct fallback triggered:', err);
    return res.json(buildFallback());
  }
});

// Cloudflare Turnstile Token Verification
app.post('/api/verify-turnstile', async (req: Request, res: Response) => {
  const { token } = req.body as { token?: string };
  const secret = process.env.TURNSTILE_SECRET_KEY;

  if (!secret) {
    return res.json({
      success: true,
      devBypass: true,
      message: 'TURNSTILE_SECRET_KEY not set; safe dev bypass active.',
    });
  }

  if (!token) {
    return res.status(400).json({ success: false, error: 'Turnstile token is required.' });
  }

  try {
    const formData = new URLSearchParams();
    formData.append('secret', secret);
    formData.append('response', token);

    const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: formData.toString(),
    });

    const result = (await verifyRes.json()) as { success: boolean; 'error-codes'?: string[] };
    return res.status(result.success ? 200 : 400).json(result);
  } catch (err) {
    console.error('Turnstile verification error:', err);
    return res.status(500).json({ success: false, error: 'Turnstile verification failed.' });
  }
});

// Google Sign-In & One Tap ID Token Verification
app.post('/api/auth/google', async (req: Request, res: Response) => {
  const { credential } = req.body as { credential?: string };
  if (!credential) {
    return res.status(400).json({ success: false, error: 'Missing Google credential token.' });
  }

  try {
    const verifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ success: false, error: 'Invalid or expired Google token.' });
    }

    const payload = (await verifyRes.json()) as {
      sub?: string;
      email?: string;
      name?: string;
      picture?: string;
      aud?: string;
    };

    const expectedClientId = process.env.VITE_GOOGLE_CLIENT_ID;
    if (expectedClientId && payload.aud !== expectedClientId) {
      return res.status(401).json({ success: false, error: 'Google Client ID mismatch.' });
    }

    if (!payload.sub || !payload.email) {
      return res.status(400).json({ success: false, error: 'Incomplete Google user profile.' });
    }

    const user = {
      sub: payload.sub,
      email: payload.email,
      name: payload.name || payload.email.split('@')[0],
      picture: payload.picture,
    };

    // Persist/update user record in Cloudflare D1 if configured
    if (getCloudflareD1Config()) {
      await queryCloudflareD1(
        `INSERT INTO users (google_sub, email, name, avatar_url, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(google_sub) DO UPDATE SET
           email = excluded.email,
           name = excluded.name,
           avatar_url = excluded.avatar_url,
           updated_at = excluded.updated_at`,
        [user.sub, user.email, user.name, user.picture || '', new Date().toISOString()]
      ).catch((err) => console.warn('D1 user upsert notice:', err));
    }

    return res.json({
      success: true,
      user,
    });
  } catch (err) {
    console.error('Google auth verification error:', err);
    return res.status(500).json({ success: false, error: 'Google authentication verification failed.' });
  }
});

// Cloud Auth & Storage Configuration Status (using shared cloudflareClient)
app.get('/api/cloud/status', (_req: Request, res: Response) => {
  const kv = Boolean(getCloudflareKvConfig());
  const d1 = Boolean(getCloudflareD1Config());
  res.json({
    googleConfigured: Boolean(process.env.VITE_GOOGLE_CLIENT_ID?.trim()),
    cloudflareConfigured: kv || d1,
    kvConfigured: kv,
    d1Configured: d1,
  });
});

// Load Student Progress from Cloudflare D1 (primary) / Workers KV (fallback)
app.get('/api/cloud/load', async (req: Request, res: Response) => {
  const userId = typeof req.query.userId === 'string' ? req.query.userId.trim() : '';
  const kv = getCloudflareKvConfig();
  const d1 = getCloudflareD1Config();
  if (!kv && !d1) {
    return res.json({ found: false, configured: false });
  }
  if (!userId) {
    return res.status(400).json({ found: false, configured: true, error: 'userId is required.' });
  }

  try {
    if (d1) {
      const d1Res = await queryCloudflareD1(
        'SELECT payload_json FROM user_progress WHERE user_id = ? LIMIT 1',
        [userId]
      );
      const row = d1Res?.result?.[0]?.results?.[0];
      if (row?.payload_json) {
        return res.json({ found: true, configured: true, source: 'd1', data: JSON.parse(row.payload_json) });
      }
    }

    if (kv) {
      const key = `fuji_user_${userId}`;
      const kvRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${kv.accountId}/storage/kv/namespaces/${kv.namespaceId}/values/${encodeURIComponent(key)}`,
        {
          headers: {
            Authorization: `Bearer ${kv.apiToken}`,
          },
        }
      );

      if (kvRes.ok) {
        const data = await kvRes.json();
        return res.json({ found: true, configured: true, source: 'kv', data });
      }
    }

    return res.json({ found: false, configured: true });
  } catch (err) {
    console.error('Cloudflare load error:', err);
    return res.status(500).json({ found: false, configured: true, error: 'Cloudflare load error.' });
  }
});

// Sync Student Progress to Cloudflare D1 + Workers KV (Free Tier)
app.post('/api/cloud/sync', async (req: Request, res: Response) => {
  const { userId, payload } = req.body as { userId?: string; payload?: unknown };
  const kv = getCloudflareKvConfig();
  const d1 = getCloudflareD1Config();
  if (!kv && !d1) {
    return res.json({ synced: false, configured: false });
  }
  if (!userId || !payload) {
    return res.status(400).json({ synced: false, configured: true, error: 'userId and payload are required.' });
  }

  try {
    const serialized = JSON.stringify(payload);
    const nowIso = new Date().toISOString();
    let d1Ok = false;
    let kvOk = false;

    if (d1) {
      const d1Res = await queryCloudflareD1(
        `INSERT INTO user_progress (user_id, payload_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at`,
        [userId, serialized, nowIso]
      );
      d1Ok = Boolean(d1Res?.success);
    }

    if (kv) {
      const key = `fuji_user_${userId}`;
      const kvRes = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${kv.accountId}/storage/kv/namespaces/${kv.namespaceId}/values/${encodeURIComponent(key)}`,
        {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${kv.apiToken}`,
            'Content-Type': 'application/json',
          },
          body: serialized,
        }
      );
      kvOk = kvRes.ok;
    }

    if (!d1Ok && !kvOk) {
      return res.status(502).json({ synced: false, configured: true, error: 'Cloudflare D1/KV write failed.' });
    }

    return res.json({ synced: true, configured: true, d1Synced: d1Ok, kvSynced: kvOk });
  } catch (err) {
    console.error('Cloudflare sync error:', err);
    return res.status(500).json({ synced: false, configured: true, error: 'Cloudflare sync error.' });
  }
});

// Safe Download Endpoint for public/downloads/ with path-traversal protection
app.get('/api/download', (req: Request, res: Response) => {
  const fileParam = typeof req.query.file === 'string' ? req.query.file.trim() : '';
  if (!fileParam) {
    return res.status(400).json({ error: 'Missing file parameter.' });
  }

  const downloadsRoot = path.resolve(__dirname, 'public', 'downloads');
  const resolvedPath = path.resolve(downloadsRoot, fileParam);

  if (!resolvedPath.startsWith(downloadsRoot + path.sep)) {
    return res.status(403).json({ error: 'Forbidden path.' });
  }

  if (!fs.existsSync(resolvedPath) || !fs.statSync(resolvedPath).isFile()) {
    return res.status(404).json({ error: 'File not found.' });
  }

  return res.download(resolvedPath, path.basename(resolvedPath));
});

// Setup Vite middleware in dev or serve dist in production
async function startServer() {
  try {
    await intelligenceStore.initialize();
    const st = intelligenceStore.getStorageStatus();
    console.log(
      `[IntelligenceStore] Ready — backend=${st.activeStorageBackend}, hydratedFrom=${st.cloudHydratedFrom || 'local'}`
    );
  } catch (err) {
    console.warn('[IntelligenceStore] Startup initialization warning (continuing with local fallback):', err);
  }

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fuji Japanese Academy server active on http://0.0.0.0:${PORT}`);
    startResearchScheduler();
  });

  let shuttingDown = false;
  const gracefulShutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[Server] Received ${signal}, flushing IntelligenceStore cloud sync...`);
    try {
      await intelligenceStore.flushCloudSync();
    } catch (err) {
      console.warn('[Server] Cloud flush during shutdown failed:', err);
    } finally {
      server.close(() => {
        process.exit(0);
      });
      setTimeout(() => process.exit(0), 2000).unref();
    }
  };

  process.once('SIGINT', () => void gracefulShutdown('SIGINT'));
  process.once('SIGTERM', () => void gracefulShutdown('SIGTERM'));
}

startServer();
