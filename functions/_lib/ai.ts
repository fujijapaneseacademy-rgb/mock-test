import { getSession } from './auth';
import {
  checkRateLimit,
  Env,
  getClientIp,
  jsonResponse,
  readJsonBodyWithLimit,
} from './security';

const DEFAULT_GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 25_000;

type AiTier = 'guest' | 'trial' | 'paid';

async function resolveAiRateLimitTier(
  request: Request,
  env: Env
): Promise<{ tier: AiTier; key: string; limit: number }> {
  const session = await getSession(request, env);
  if (!session) {
    return {
      tier: 'guest',
      key: `ai:guest:${getClientIp(request)}`,
      limit: 10,
    };
  }

  if (env.DB) {
    try {
      const sub = await env.DB.prepare(
        `SELECT id, expires_at FROM subscriptions
         WHERE user_id = ? AND status = 'active'
         ORDER BY created_at DESC LIMIT 1`
      )
        .bind(session.userId)
        .first<{ id?: string; expires_at?: string | null }>();

      const nowIso = new Date().toISOString();
      if (sub?.id && (!sub.expires_at || sub.expires_at > nowIso)) {
        return {
          tier: 'paid',
          key: `ai:user:${session.userId}`,
          limit: 200,
        };
      }
    } catch {
      // Fall back to trial rate limit if D1 lookup fails
    }
  }

  return {
    tier: 'trial',
    key: `ai:user:${session.userId}`,
    limit: 30,
  };
}

function getModel(env: Env, kind: 'default' | 'exam' | 'fast'): string {
  if (kind === 'exam') {
    return env.GEMINI_EXAM_MODEL?.trim() || env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  }
  if (kind === 'fast') {
    return env.GEMINI_FAST_MODEL?.trim() || env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  }
  return env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

async function callGeminiJson(
  env: Env,
  params: {
    model: string;
    prompt: string;
    systemInstruction?: string;
    temperature?: number;
    responseSchema?: Record<string, unknown>;
  }
): Promise<{ ok: true; data: unknown; model: string } | { ok: false; status: number; error: string }> {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error: 'AI feedback unavailable: GEMINI_API_KEY is not configured on the server.',
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    params.model
  )}:generateContent`;

  const generationConfig: Record<string, unknown> = {
    responseMimeType: 'application/json',
  };
  if (typeof params.temperature === 'number') {
    generationConfig.temperature = params.temperature;
  }
  if (params.responseSchema) {
    generationConfig.responseSchema = params.responseSchema;
  }

  const requestPayload: Record<string, unknown> = {
    contents: [
      {
        role: 'user',
        parts: [{ text: params.prompt }],
      },
    ],
    generationConfig,
  };

  if (params.systemInstruction) {
    requestPayload.systemInstruction = {
      parts: [{ text: params.systemInstruction }],
    };
  }

  let lastStatus = 502;
  let lastError = 'Gemini API request failed.';

  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 800));
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(requestPayload),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      });

      if (res.status === 429 || res.status >= 500) {
        lastStatus = res.status;
        const errText = await res.text().catch(() => '');
        lastError = `Gemini upstream error (${res.status})${errText ? `: ${errText.slice(0, 200)}` : ''}`;
        continue;
      }

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        return {
          ok: false,
          status: res.status >= 400 && res.status < 600 ? res.status : 502,
          error: `Gemini API error (${res.status})${errText ? `: ${errText.slice(0, 200)}` : ''}`,
        };
      }

      const payload = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };

      const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) {
        return { ok: false, status: 502, error: 'Gemini returned an empty response.' };
      }

      const parsed = JSON.parse(text);
      return { ok: true, data: parsed, model: params.model };
    } catch (err: any) {
      lastStatus = err?.name === 'TimeoutError' ? 504 : 502;
      lastError = err?.message || 'Gemini request timed out or failed.';
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}

export async function handleAiRoute(
  request: Request,
  env: Env,
  route: string
): Promise<Response | null> {
  if (!route.startsWith('/ai/') || request.method !== 'POST') {
    return null;
  }

  if (!env.GEMINI_API_KEY?.trim()) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        error: 'AI feedback unavailable: GEMINI_API_KEY is not configured on the server.',
      },
      503
    );
  }

  const rlTarget = await resolveAiRateLimitTier(request, env);
  const rate = await checkRateLimit(env, rlTarget.key, rlTarget.limit, 3600);
  if (!rate.allowed) {
    return jsonResponse(
      request,
      env,
      {
        success: false,
        error: `AI rate limit exceeded for ${rlTarget.tier} tier (${rlTarget.limit}/hour). Please try again later.`,
      },
      429
    );
  }

  const parsedBody = await readJsonBodyWithLimit<Record<string, any>>(request, 1_048_576);
  if (!parsedBody.ok) {
    return jsonResponse(request, env, { success: false, error: parsedBody.error }, parsedBody.status);
  }
  const body = parsedBody.data;

  // 1. POST /api/ai/diagnose
  if (route === '/ai/diagnose') {
    const {
      examTitle = 'JLPT Mock Exam',
      level = 'N5',
      score = 0,
      maxScore = 100,
      percentage = 0,
      sectionScores = [],
      mcqQuestions = [],
      userMcqAnswers = {},
      openEndedQuestions = [],
      userOpenEndedAnswers = {},
    } = body;

    const prompt = `
You are an expert Japanese Language Proficiency Test (JLPT) Master Instructor and Chief Evaluator at "Fuji Japanese Academy".
A student just submitted a JLPT ${level} practice mock exam titled "${examTitle}".

Student Performance Summary:
- Overall Score: ${score} / ${maxScore} (${percentage}%)
- Section Scores: ${JSON.stringify(sectionScores)}

Multiple Choice Questions & Answers:
${JSON.stringify(
  (Array.isArray(mcqQuestions) ? mcqQuestions : []).map((q: any) => ({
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
  (Array.isArray(openEndedQuestions) ? openEndedQuestions : []).map((q: any) => ({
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
}`;

    const aiRes = await callGeminiJson(env, {
      model: getModel(env, 'default'),
      prompt,
      temperature: 0.3,
    });
    if (!aiRes.ok) {
      return jsonResponse(request, env, { success: false, error: aiRes.error }, aiRes.status);
    }
    return jsonResponse(request, env, {
      success: true,
      diagnostic: aiRes.data,
      source: 'gemini-ai',
      model: aiRes.model,
    });
  }

  // 2. POST /api/ai/research-question
  if (route === '/ai/research-question') {
    const {
      track = 'jlpt',
      level = 'N3',
      prompt = '',
      options = [],
      correctIndex = 0,
      explanation = '',
      userSelectedOption,
      userInquiry = '',
    } = body;

    if (!String(prompt).trim()) {
      return jsonResponse(request, env, { success: false, error: 'prompt is required.' }, 400);
    }

    const examTitle = track === 'nat_test' ? `NAT-TEST ${level}` : `JLPT ${level}`;
    const optList = Array.isArray(options) ? options : [];
    const aiPrompt = `
You are the Chief Academic Researcher and Japanese Linguistics Master at "Fuji Japanese Academy", specializing in authentic preparation for the official JLPT and NAT-TEST.

Perform an exhaustive, master-level academic research breakdown of this ${examTitle} examination question:
Question Prompt:
${prompt}

Options:
${optList.map((opt: string, idx: number) => `(${idx + 1}) ${opt} ${idx === correctIndex ? '[CORRECT KEY]' : '[DISTRACTOR]'}`).join('\n')}

Standard Answer Key: Option (${Number(correctIndex) + 1}) - ${optList[correctIndex] ?? ''}
Baseline Explanation: ${explanation}
${userSelectedOption !== undefined ? `Student's Choice: Option (${Number(userSelectedOption) + 1}) - ${optList[userSelectedOption] ?? ''}` : ''}
${userInquiry ? `Student's Specific Inquiry: "${userInquiry}"` : ''}

Provide a deep pedagogical breakdown in strict JSON format:
{
  "grammarRule": {
    "name": "Target grammar or vocabulary pattern",
    "formationFormula": "Exact structural connection rule",
    "englishMeaning": "Clear, nuanced English translation of the core rule",
    "nuanceContrast": "Detailed distinction explaining how this differs from similar grammar patterns",
    "examFrequency": "High / Medium / Essential for ${examTitle}"
  },
  "syntaxBreakdown": [
    {
      "token": "Japanese segment or particle",
      "role": "Grammatical role",
      "detail": "Why this specific form is required here"
    }
  ],
  "distractorAnalysis": [
    {
      "optionIndex": 0,
      "optionText": "text",
      "isCorrect": true,
      "whyWrongOrRight": "Detailed linguistic reason",
      "learnerTrap": "The exact trap the test creators set"
    }
  ],
  "particleNuance": "Crucial notes on particle usage in this question",
  "examClearingTip": "Strategic rule of thumb to immediately spot and solve this question type",
  "variationExercise": {
    "prompt": "A brand new authentic ${examTitle} practice question testing the EXACT same pattern",
    "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
    "correctIndex": 0,
    "explanation": "Brief explanation of the correct choice"
  }
}`;

    const aiRes = await callGeminiJson(env, {
      model: getModel(env, 'default'),
      prompt: aiPrompt,
      temperature: 0.2,
    });
    if (!aiRes.ok) {
      return jsonResponse(request, env, { success: false, error: aiRes.error }, aiRes.status);
    }
    return jsonResponse(request, env, {
      success: true,
      research: aiRes.data,
      source: 'gemini-ai',
      model: aiRes.model,
    });
  }

  // 3. POST /api/ai/generate-variation
  if (route === '/ai/generate-variation') {
    const { track = 'jlpt', level = 'N3', grammarPoint = '', promptText = '' } = body;
    const examTitle = track === 'nat_test' ? `NAT-TEST ${level}` : `JLPT ${level}`;
    const genPrompt = `
Generate an authentic, official-style ${examTitle} multiple-choice question testing: "${grammarPoint || promptText}".
Follow official Japanese test booklet conventions.

Return strictly in JSON:
{
  "prompt": "Japanese sentence with （　） or underlined word",
  "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
  "correctIndex": 0,
  "englishTranslation": "Full English translation of the correct sentence",
  "explanation": "Precise grammatical explanation of why this answer is correct and why other choices fail",
  "romaji": "Romaji reading of the sentence"
}`;

    const aiRes = await callGeminiJson(env, {
      model: getModel(env, 'fast'),
      prompt: genPrompt,
      temperature: 0.4,
    });
    if (!aiRes.ok) {
      return jsonResponse(request, env, { success: false, error: aiRes.error }, aiRes.status);
    }
    return jsonResponse(request, env, {
      success: true,
      variation: aiRes.data,
      source: 'gemini-ai',
      model: aiRes.model,
    });
  }

  // 4. POST /api/ai/generate-questions
  if (route === '/ai/generate-questions') {
    const {
      level = 'N5',
      category = 'vocabulary-context',
      count = 3,
      topic = 'everyday life and studies',
      difficulty = 'standard',
    } = body;

    const requestedCount = Math.min(Math.max(parseInt(String(count), 10) || 1, 1), 10);
    const generationPrompt = `
You are an expert test creator for the Japanese Language Proficiency Test (JLPT) at "Fuji Japanese Academy".
Create ${requestedCount} authentic JLPT ${level} exam questions for the category: "${category}".
Topic focus: "${topic}". Difficulty profile: "${difficulty}".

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
        { "optionIndex": 0, "optionText": "text", "isCorrect": true, "explanation": "Why correct", "trapType": "Correct pattern" },
        { "optionIndex": 1, "optionText": "text", "isCorrect": false, "explanation": "Why incorrect", "trapType": "Common learner mistake" },
        { "optionIndex": 2, "optionText": "text", "isCorrect": false, "explanation": "Why incorrect", "trapType": "Wrong particle agreement" },
        { "optionIndex": 3, "optionText": "text", "isCorrect": false, "explanation": "Why incorrect", "trapType": "Semantic mismatch" }
      ]
    }
  }
]`;

    const aiRes = await callGeminiJson(env, {
      model: getModel(env, 'default'),
      prompt: generationPrompt,
      temperature: 0.35,
    });
    if (!aiRes.ok) {
      return jsonResponse(request, env, { success: false, error: aiRes.error }, aiRes.status);
    }

    const generatedItems = Array.isArray(aiRes.data) ? aiRes.data : [aiRes.data];
    const timestamp = new Date().toISOString();
    const catCode = String(category).includes('kanji')
      ? 'K'
      : String(category).includes('vocab')
      ? 'V'
      : String(category).includes('grammar')
      ? 'G'
      : String(category).includes('reading')
      ? 'R'
      : 'L';

    const questionsWithIds = generatedItems.map((item: any) => {
      const randSuffix = crypto.randomUUID().slice(0, 4).toUpperCase();
      return {
        id: `FJ-${level}-${catCode}-${randSuffix}`,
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
        author: `Gemini (${aiRes.model})`,
        reviewerNotes: 'Generated via Fuji AI Generator. Pending academic review.',
        version: 1,
        tags: item.tags || [level, category, 'AI-Generated'],
        createdAt: timestamp,
        researchData: item.researchData,
      };
    });

    return jsonResponse(request, env, {
      success: true,
      questions: questionsWithIds,
      source: aiRes.model,
    });
  }

  // 5. POST /api/ai/generate-mock-exam
  if (route === '/ai/generate-mock-exam') {
    const {
      level = 'N5',
      pastExamEra = 'Multi-Year Past JLPT Benchmark',
      mcqCount = 6,
      openEndedCount = 2,
      focusCategories = ['kanji-reading', 'vocabulary-context', 'grammar-structure', 'reading-comprehension'],
      topicTheme = 'Comprehensive Official Readiness',
      pinnedStudyPatterns = [],
      pinnedKanji = [],
    } = body;

    const safeMcqCount = Math.min(Math.max(parseInt(String(mcqCount), 10) || 6, 2), 12);
    const safeOpenEndedCount = Math.min(Math.max(parseInt(String(openEndedCount), 10) || 1, 1), 4);

    const levelGuidelines: Record<string, string> = {
      N5: 'JLPT N5 (Beginner A1): ~100 basic kanji, ~800 core vocab, particles は/が/を/に/で/へ, polite ます/です forms, て-form requests/sequences.',
      N4: 'JLPT N4 (Elementary A2): ~300 kanji, ~1500 vocab, transitive/intransitive verb pairs, conditionals (たら/ば/と/なら), passive/potential, basic keigo.',
      N3: 'JLPT N3 (Intermediate B1/B2): ~650 kanji, ~3750 vocab, epistemic nuances (わけがない/わけではない/はずだ), causative/passive, contrast connectors.',
      N2: 'JLPT N2 (Pre-Advanced B2/C1): ~1000 kanji, ~6000 vocab, formal written grammar (に際して/にほかならない/次第/かねない), business keigo.',
      N1: 'JLPT N1 (Mastery C1/C2): ~2000 kanji, ~10000 vocab, classical literary residues (ざるを得ない/を余儀なくされる/極まりない), abstract critiques.',
    };

    const promptText = `
You are the Chief JLPT Examination Architect at Fuji Japanese Academy.
Generate a complete, authentic JLPT ${level} Mock Examination modeled closely on official previous JLPT exams (${pastExamEra}).

Level Specification:
${levelGuidelines[String(level)] || levelGuidelines.N5}

Exam Blueprint Requirements:
1. Total Multiple-Choice Questions (MCQs): Generate exactly ${safeMcqCount} MCQs distributed across: ${(Array.isArray(focusCategories) ? focusCategories : []).join(', ')}.
   - Every MCQ must have type "mcq", exactly 4 plausible choices, and a single unambiguous correctIndex (0..3).
   - Include "researchData" with grammarPoint, grammarFormula, englishExplanation, translation, officialRuleReference, and distractorAnalysis.
2. Total Open-Ended Questions: Generate exactly ${safeOpenEndedCount} open-ended Japanese writing questions (type "open-ended") with modelAnswer, explanation, and rubricFocus.
3. Topic / Theme: "${topicTheme}"
   - Target Grammar Patterns: ${Array.isArray(pinnedStudyPatterns) && pinnedStudyPatterns.length > 0 ? pinnedStudyPatterns.join(', ') : `High-yield JLPT ${level} core grammar`}
   - Target Kanji: ${Array.isArray(pinnedKanji) && pinnedKanji.length > 0 ? pinnedKanji.join(', ') : `High-yield JLPT ${level} kanji`}
4. Organize into sections (title, japaneseTitle, description, questions) ensuring every section has at least 1 question.`;

    const aiRes = await callGeminiJson(env, {
      model: getModel(env, 'exam'),
      prompt: promptText,
      systemInstruction:
        'You create authentic Japanese Language Proficiency Test (JLPT) N5-N1 mock examinations grounded in historical JLPT exam structures and level-accurate Japanese linguistics.',
      responseSchema: {
        type: 'OBJECT',
        properties: {
          title: { type: 'STRING' },
          subtitle: { type: 'STRING' },
          yearReference: { type: 'STRING' },
          durationMinutes: { type: 'INTEGER' },
          sections: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                title: { type: 'STRING' },
                japaneseTitle: { type: 'STRING' },
                description: { type: 'STRING' },
                questions: {
                  type: 'ARRAY',
                  items: {
                    type: 'OBJECT',
                    properties: {
                      type: { type: 'STRING' },
                      mondaiLabel: { type: 'STRING' },
                      category: { type: 'STRING' },
                      prompt: { type: 'STRING' },
                      promptFurigana: { type: 'STRING' },
                      readingPassage: { type: 'STRING' },
                      listeningScript: { type: 'STRING' },
                      audioText: { type: 'STRING' },
                      options: { type: 'ARRAY', items: { type: 'STRING' } },
                      correctIndex: { type: 'INTEGER' },
                      modelAnswer: { type: 'STRING' },
                      explanation: { type: 'STRING' },
                      rubricFocus: { type: 'STRING' },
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
    });

    if (!aiRes.ok) {
      return jsonResponse(request, env, { success: false, error: aiRes.error }, aiRes.status);
    }

    return jsonResponse(request, env, {
      success: true,
      generatedExam: aiRes.data,
      source: aiRes.model,
    });
  }

  // 6. POST /api/ai/speaking-feedback
  if (route === '/ai/speaking-feedback') {
    const {
      scenarioTitle = 'Japanese Conversation',
      promptJp = '',
      targetPhrases = [],
      studentResponse = '',
      level = 'N4',
    } = body;

    if (!String(studentResponse).trim()) {
      return jsonResponse(request, env, { error: 'studentResponse is required.' }, 400);
    }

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

    const aiRes = await callGeminiJson(env, {
      model: getModel(env, 'fast'),
      prompt,
      temperature: 0.3,
    });
    if (!aiRes.ok) {
      return jsonResponse(request, env, { success: false, error: aiRes.error }, aiRes.status);
    }

    const parsed = aiRes.data as Record<string, any>;
    return jsonResponse(request, env, {
      score: typeof parsed.score === 'number' ? parsed.score : undefined,
      naturalness: parsed.naturalness || 'Clear and polite response.',
      grammarFeedback: parsed.grammarFeedback || 'Grammar structure evaluated.',
      particleNotes: parsed.particleNotes || 'Particles evaluated.',
      keigoCheck: parsed.keigoCheck || 'Politeness level evaluated.',
      improvedNativeResponse: parsed.improvedNativeResponse || studentResponse,
      source: aiRes.model,
    });
  }

  // 7. POST /api/ai/deconstruct
  if (route === '/ai/deconstruct') {
    const { sentence = '' } = body;
    if (!String(sentence).trim()) {
      return jsonResponse(request, env, { error: 'sentence is required.' }, 400);
    }

    const cleanSentence = String(sentence).trim();
    const prompt = `You are a Japanese linguistics expert. Deconstruct this Japanese sentence for a JLPT learner ("Particle X-Ray"):
Sentence: "${cleanSentence}"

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
      "conjugationNote": "Verb/adjective conjugation form or '-' if not applicable"
    }
  ]
}`;

    const aiRes = await callGeminiJson(env, {
      model: getModel(env, 'fast'),
      prompt,
      temperature: 0.2,
    });
    if (!aiRes.ok) {
      return jsonResponse(request, env, { success: false, error: aiRes.error }, aiRes.status);
    }

    const parsed = aiRes.data as Record<string, any>;
    return jsonResponse(request, env, {
      sentence: parsed.sentence || cleanSentence,
      englishTranslation: parsed.englishTranslation || '',
      grammarSummary: parsed.grammarSummary || '',
      tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
      source: aiRes.model,
    });
  }

  return jsonResponse(request, env, { error: `Unknown AI route: ${route}` }, 404);
}
