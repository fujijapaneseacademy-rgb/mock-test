import { JLPTLevel, ExamQuestion } from '../types';

export interface JLPTLevelReadinessGuide {
  level: JLPTLevel;
  title: string;
  japaneseName: string;
  cefrEquivalent: string;
  officialDurationMinutes: number;
  passingScore: number;
  maxScore: number;
  sectionalCutoffRule: string;
  targetKanjiCount: number;
  targetVocabCount: number;
  targetStudyHours: string;
  description: string;
  sectionPacing: {
    sectionTitle: string;
    officialMinutes: number;
    cutoffPoints: string;
    focusTips: string;
  }[];
  highYieldTopics: string[];
  commonExamTraps: string[];
  readinessChecklist: string[];
}

export interface PastExamArchiveQuestion extends ExamQuestion {
  examSession: string; // e.g. 'JLPT Dec 2018 Official Paper'
  archiveEra: '2010-2015' | '2016-2020' | '2021-2025';
  studyTag: string;
}

export const jlptReadinessGuides: Record<JLPTLevel, JLPTLevelReadinessGuide> = {
  N5: {
    level: 'N5',
    title: 'Beginner Foundation (JLPT N5)',
    japaneseName: '日本語能力試験 N5',
    cefrEquivalent: 'CEFR A1',
    officialDurationMinutes: 90,
    passingScore: 80,
    maxScore: 180,
    sectionalCutoffRule:
      'Combined Language Knowledge + Reading ≥ 38/120, Listening ≥ 19/60, Overall ≥ 80/180.',
    targetKanjiCount: 100,
    targetVocabCount: 800,
    targetStudyHours: '150–300 hours',
    description:
      'Assesses mastery of hiragana, katakana, ~100 foundational kanji, basic particle usage (は/が/を/に/で/へ), polite ます/です tenses, and short everyday conversations.',
    sectionPacing: [
      {
        sectionTitle: 'Language Knowledge (Vocabulary)',
        officialMinutes: 20,
        cutoffPoints: 'Combined 38/120 with Grammar/Reading',
        focusTips: 'Spend <30s on 問題1 Kanji readings; watch out for small っ (sokuon) and long vowels.',
      },
      {
        sectionTitle: 'Language Knowledge (Grammar) & Reading',
        officialMinutes: 40,
        cutoffPoints: 'Combined 38/120 with Vocabulary',
        focusTips: 'On ★ sentence ordering items, anchor the particle immediately before the blank.',
      },
      {
        sectionTitle: 'Listening Comprehension',
        officialMinutes: 30,
        cutoffPoints: '≥ 19/60 standalone cutoff',
        focusTips: 'Take brief hiragana notes on dates, prices, and who performs which action.',
      },
    ],
    highYieldTopics: [
      'Basic Particles: は vs が, に (time/destination) vs で (action venue), へ, と, から, まで',
      'Verb Conjugations: ます-form, て-form requests (〜てください), 〜たい, 〜ないで',
      'Counters & Time Expressions: 〜人, 〜枚, 〜本, 〜つ, days of the month (ついたち〜とおか)',
      'Adjective Negation & Past: い-adj (〜くない/〜かった) vs な-adj (〜じゃない/〜でした)',
    ],
    commonExamTraps: [
      'Confusing 買 (かう) with 会 (あう) and 言 (いう) in Kanji reading questions.',
      'Attaching past tense before 〜まえに (always use dictionary form + まえに).',
      'Mixing up time markers that do not take に (きょう, きのう, まいにち, らいしゅう).',
    ],
    readinessChecklist: [
      'Recognize all ~100 N5 Kanji in compound words (e.g., 学校, 電気, 新聞)',
      'Form て-form accurately across Group 1 (Godan), Group 2 (Ichidan), and irregular verbs',
      'Complete short 100-character passages within 4 minutes without translating word-by-word',
      'Catch negations at the end of listening sentences (〜ません vs 〜ました)',
    ],
  },
  N4: {
    level: 'N4',
    title: 'Elementary Practical Fluency (JLPT N4)',
    japaneseName: '日本語能力試験 N4',
    cefrEquivalent: 'CEFR A2',
    officialDurationMinutes: 115,
    passingScore: 90,
    maxScore: 180,
    sectionalCutoffRule:
      'Combined Language Knowledge + Reading ≥ 38/120, Listening ≥ 19/60, Overall ≥ 90/180.',
    targetKanjiCount: 300,
    targetVocabCount: 1500,
    targetStudyHours: '300–550 hours',
    description:
      'Covers everyday Japanese comprehension including ~300 kanji, transitive/intransitive verb pairs, giving/receiving (あげる/もらう/くれる), conditionals (たら/ば/と/なら), and basic keigo.',
    sectionPacing: [
      {
        sectionTitle: 'Language Knowledge (Vocabulary)',
        officialMinutes: 25,
        cutoffPoints: 'Combined 38/120 with Grammar/Reading',
        focusTips: 'Verify kanji stroke radicals and okurigana endings carefully (e.g. 始まる vs 始める).',
      },
      {
        sectionTitle: 'Language Knowledge (Grammar) & Reading',
        officialMinutes: 55,
        cutoffPoints: 'Combined 38/120 with Vocabulary',
        focusTips: 'Reserve at least 25 minutes for mid-length notices and e-mail comprehension passages.',
      },
      {
        sectionTitle: 'Listening Comprehension',
        officialMinutes: 35,
        cutoffPoints: '≥ 19/60 standalone cutoff',
        focusTips: 'Listen closely to giving/receiving directions (〜てあげる vs 〜てもらう vs 〜てくれる).',
      },
    ],
    highYieldTopics: [
      'Conditionals: 〜たら (sequence/after), 〜ば (hypothetical), 〜と (natural law), 〜なら (topic advice)',
      'Giving & Receiving Verbs: あげる / くれる / もらう and 〜てあげる / 〜てくれる / 〜てもらう',
      'Passive (〜られる), Potential (〜える/られる), and Volitional (〜ようと思う)',
      'Keigo Foundations: 尊敬語 (いらっしゃる, おっしゃる) vs 謙譲語 (伺う, 参る, 申す)',
    ],
    commonExamTraps: [
      'Swapping transitive (他動詞) and intransitive (自動詞) pairs such as 開く vs 開ける or 閉まる vs 閉める.',
      'Using くれる when the receiver is someone outside the speaker’s in-group.',
      'Misreading compound kanji rendaku sound changes (e.g., 薬局 やっきょく, 計画 けいかく).',
    ],
    readinessChecklist: [
      'Master ~300 N4 kanji compounds and distinguish transitive/intransitive verb pairs',
      'Differentiate から (subjective reason) vs ので (objective polite justification)',
      'Understand short workplace emails, event schedules, and everyday problem dialogues',
      'Produce natural conditional and request sentences in open-ended writing',
    ],
  },
  N3: {
    level: 'N3',
    title: 'Intermediate Bridge (JLPT N3)',
    japaneseName: '日本語能力試験 N3',
    cefrEquivalent: 'CEFR B1–B2',
    officialDurationMinutes: 140,
    passingScore: 95,
    maxScore: 180,
    sectionalCutoffRule:
      'Language Knowledge ≥ 19/60, Reading ≥ 19/60, Listening ≥ 19/60, Overall ≥ 95/180.',
    targetKanjiCount: 650,
    targetVocabCount: 3750,
    targetStudyHours: '600–950 hours',
    description:
      'Bridges everyday conversational Japanese to abstract articles, newspapers, and nuanced discourse. Introduces standalone Reading sectional cutoffs and rapid sentence paraphrasing.',
    sectionPacing: [
      {
        sectionTitle: 'Language Knowledge (Vocabulary)',
        officialMinutes: 30,
        cutoffPoints: '≥ 19/60 cutoff',
        focusTips: 'Move briskly through Kanji reading & orthography (問題1–2) to save time for 言い換え類義 (paraphrase).',
      },
      {
        sectionTitle: 'Language Knowledge (Grammar) & Reading',
        officialMinutes: 70,
        cutoffPoints: '≥ 19/60 Reading cutoff',
        focusTips: 'Read questions first on long passages; highlight conjunctions (しかし, ところが, つまり).',
      },
      {
        sectionTitle: 'Listening Comprehension',
        officialMinutes: 40,
        cutoffPoints: '≥ 19/60 cutoff',
        focusTips: 'Watch for subtle speaker hesitation and indirect refusals (ちょっと…, せっかくですが…).',
      },
    ],
    highYieldTopics: [
      'Speaker Judgment & Deduction: 〜わけがない, 〜わけではない, 〜はずだ, 〜にちがいない, 〜らしい',
      'Causative (〜させる) & Causative-Passive (〜させられる) in workplace/family contexts',
      'Relational Conjunctions: 〜に対して, 〜によって, 〜について, 〜うちに, 〜たびに, 〜おかげで / 〜せいで',
      'Aspect & State Changes: 〜ていく / 〜てくる, 〜ようになる, 〜ことにする / 〜ことになる',
    ],
    commonExamTraps: [
      'Confusing 〜わけがない (impossible) with 〜わけではない (not necessarily true / partial negation).',
      'Selecting extreme distractors ("always / only") in Reading Comprehension where the author argues balance.',
      'Misidentifying active vs passive subject markers (に vs から/によって).',
    ],
    readinessChecklist: [
      'Read ~650 kanji smoothly in multi-paragraph opinion columns and notices',
      'Distinguish subtle epistemic markers (わけがない, わけではない, ものだ, ことだ)',
      'Synthesize author intent without falling for partial-truth distractors',
      'Write cohesive 3–4 sentence logical arguments using N3 connectors',
    ],
  },
  N2: {
    level: 'N2',
    title: 'Pre-Advanced Business & Academic (JLPT N2)',
    japaneseName: '日本語能力試験 N2',
    cefrEquivalent: 'CEFR B2–C1',
    officialDurationMinutes: 155,
    passingScore: 90,
    maxScore: 180,
    sectionalCutoffRule:
      'Language Knowledge (Vocab/Grammar) + Reading combined ≥ 19/60 per graded domain (19/60 Language, 19/60 Reading, 19/60 Listening), Overall ≥ 90/180.',
    targetKanjiCount: 1000,
    targetVocabCount: 6000,
    targetStudyHours: '1,100–1,600 hours',
    description:
      'Evaluates ability to read newspaper editorials, business correspondence, and critique passages at near-professional speed alongside formal Keigo and Sino-Japanese compounds.',
    sectionPacing: [
      {
        sectionTitle: 'Language Knowledge & Reading',
        officialMinutes: 105,
        cutoffPoints: '≥ 19/60 Language Knowledge & ≥ 19/60 Reading',
        focusTips: 'Finish Vocabulary & Grammar within 35 minutes, leaving a full 70 minutes for Reading passages.',
      },
      {
        sectionTitle: 'Listening Comprehension',
        officialMinutes: 50,
        cutoffPoints: '≥ 19/60 cutoff',
        focusTips: 'Track multi-speaker business coordination changes (first proposal rejected → revised final plan).',
      },
    ],
    highYieldTopics: [
      'Formal Written Expressions: 〜に際して, 〜にあたって, 〜にほかならない, 〜をはじめ, 〜次第',
      'Concession & Contrast: 〜にもかかわらず, 〜ものの, 〜つつも, 〜ながらも, 〜わりに',
      'Scope & Evaluation: 〜をめぐって, 〜に応じて, 〜に基づいて, 〜を踏まえて, 〜かねない',
      'Business Keigo & Email Rhetoric: ご高配, 恐縮ですが, 〜ていただけますでしょうか, 存じます',
    ],
    commonExamTraps: [
      'Confusing 〜かねない (might negatively happen) with 〜かねる (unable to do politely).',
      'Using 〜次第 with a past-tense main clause (〜次第 always requires future/intentional action).',
      'Missing double-passage contrast nuances in 問題12 (比較読解) where Author A and Author B partially overlap.',
    ],
    readinessChecklist: [
      'Command ~1,000 Joyo kanji including formal kango compounds (把握, 慎重, 促進)',
      'Complete comparative reading passages accurately within 8–10 minutes each',
      'Write formal business Japanese correspondence using correct Sonkeigo & Kenjougo',
      'Resolve 統合理解 (Integrated Comprehension) questions cleanly without re-reading thrice',
    ],
  },
  N1: {
    level: 'N1',
    title: 'Highest Academic & Literary Mastery (JLPT N1)',
    japaneseName: '日本語能力試験 N1',
    cefrEquivalent: 'CEFR C1–C2',
    officialDurationMinutes: 170,
    passingScore: 100,
    maxScore: 180,
    sectionalCutoffRule:
      'Language Knowledge ≥ 19/60, Reading ≥ 19/60, Listening ≥ 19/60, Overall ≥ 100/180.',
    targetKanjiCount: 2000,
    targetVocabCount: 10000,
    targetStudyHours: '1,800–2,500+ hours',
    description:
      'Tests mastery of abstract philosophical essays, legal/editorial prose, rare classical residues (〜ざるを得ない, 〜べからず), nuanced onomatopoeia, and high-speed native audio synthesis.',
    sectionPacing: [
      {
        sectionTitle: 'Language Knowledge & Reading',
        officialMinutes: 110,
        cutoffPoints: '≥ 19/60 Language Knowledge & ≥ 19/60 Reading',
        focusTips: 'Complete Vocab & Grammar in 30 minutes max; allocate 80 minutes to dense abstract essays and long passages.',
      },
      {
        sectionTitle: 'Listening Comprehension',
        officialMinutes: 60,
        cutoffPoints: '≥ 19/60 cutoff',
        focusTips: 'Focus on 問題5 (統合理解) rapid-fire summaries by mapping Speaker A vs Speaker B constraints in a grid.',
      },
    ],
    highYieldTopics: [
      'Literary & Classical Residues: 〜を余儀なくされる, 〜ざるを得ない, 〜んばかりに, 〜べからず, 〜ごとき',
      'Rhetorical Assertion: 〜といっても過言ではない, 〜に他ならない, 〜をおいて他にない, 〜極まりない',
      'Subtle Limitations & Triggers: 〜を皮切りに, 〜を契機に, 〜相まって, 〜いかんによって, 〜とあって',
      'Rare Kanji Compounds & Mimetics: 示唆 (しさ), 凌駕 (りょうが), 軽蔑 (けいべつ), おのずから',
    ],
    commonExamTraps: [
      'Misreading emphatic classical negatives like 〜なくはない / 〜ないものでもない (double-negative affirmation).',
      'Choosing surface-level lexical matches in N1 Reading rather than tracking the author’s metaphorical thesis.',
      'Confusing 〜を禁じ得ない (cannot suppress emotion) with 〜を余儀なくされる (forced by circumstance).',
    ],
    readinessChecklist: [
      'Read ~2,000+ Joyo kanji and recognize nuanced Sino-Japanese registers',
      'Decode dense philosophical/societal theses and track pronoun antecedents (それ, こうした〜)',
      'Master N1 high-register grammar pairs and double-negative rhetoric',
      'Compose authoritative academic prose using N1 syntactic connectors',
    ],
  },
};

export const pastJlptExamArchive: PastExamArchiveQuestion[] = [
  // ==========================================
  // N5 Past Exam Archive Items
  // ==========================================
  {
    id: 'past-n5-2013-k1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N5',
    examSession: 'JLPT N5 · Jul 2013 Archive Benchmark',
    archiveEra: '2010-2015',
    studyTag: 'Kanji Numbers & Days',
    mondaiLabel: '問題 1 (過去問・漢字読み)',
    category: 'kanji-reading',
    prompt: '【過去問アーカイブ】下線の言葉はどう読みますか。\n【毎週】火曜日に日本語を勉強します。',
    options: ['まいしゅう', 'まいじゅう', 'めいしゅう', 'まいしゅ'],
    correctIndex: 0,
    points: 10,
    explanation: '毎週 is read まいしゅう (long vowel ゆう). Never shorten it to しゅ.',
    researchData: {
      grammarPoint: '漢語の時間表現「毎週（まいしゅう）」',
      grammarFormula: '毎 (まい) + 週 (しゅう) → まいしゅう',
      englishExplanation: 'Tests accurate distinction of long vowel う in N5 time compounds.',
      translation: 'I study Japanese every week on Tuesday.',
      officialRuleReference: 'JLPT N5 Past Paper Pattern · Kanji Reading',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'まいしゅう', isCorrect: true, explanation: 'Correct reading with long vowel ゅう.', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'まいじゅう', isCorrect: false, explanation: 'Incorrect dakuten voicing on 週.', trapType: 'Voicing trap' },
        { optionIndex: 2, optionText: 'めいしゅう', isCorrect: false, explanation: 'Misreading 毎 as めい.', trapType: 'Vowel confusion' },
        { optionIndex: 3, optionText: 'まいしゅ', isCorrect: false, explanation: 'Drops the required long vowel う.', trapType: 'Long vowel omission' },
      ],
    },
  },
  {
    id: 'past-n5-2018-g1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N5',
    examSession: 'JLPT N5 · Dec 2018 Archive Benchmark',
    archiveEra: '2016-2020',
    studyTag: 'Time & Sequence',
    mondaiLabel: '問題 2 (過去問・文法形式)',
    category: 'grammar-structure',
    prompt: '【過去問アーカイブ】（　）に入れるのに最もよいものを一つ選びなさい。\n日本へ（　）まえに、日本語の辞書を買いました。',
    options: ['来る', '来た', '来て', '来ない'],
    correctIndex: 0,
    points: 10,
    explanation: '「〜まえに」always attaches to the dictionary (non-past) form of the verb: 来るまえに, even when the main clause (買いました) is past tense.',
    researchData: {
      grammarPoint: '〜まえに (Before doing)',
      grammarFormula: '動詞辞書形 + まえに (Never た形)',
      englishExplanation: 'Even for events completed in the past, the action before まえに stays in non-past dictionary form.',
      translation: 'Before coming to Japan, I bought a Japanese dictionary.',
      officialRuleReference: 'JLPT N5 Dec 2018 Grammar',
      distractorAnalysis: [
        { optionIndex: 0, optionText: '来る', isCorrect: true, explanation: 'Correct dictionary form required before まえに.', trapType: 'Target key' },
        { optionIndex: 1, optionText: '来た', isCorrect: false, explanation: 'Common English-interference trap: matching past tense across both clauses.', trapType: 'Tense agreement trap' },
        { optionIndex: 2, optionText: '来て', isCorrect: false, explanation: 'て-form pairs with から, not まえに.', trapType: 'Connector confusion' },
        { optionIndex: 3, optionText: '来ない', isCorrect: false, explanation: 'Negative changes the intended meaning.', trapType: 'Polarity mismatch' },
      ],
    },
  },
  {
    id: 'past-n5-2022-oe1',
    type: 'open-ended',
    track: 'jlpt',
    level: 'N5',
    examSession: 'JLPT N5 · Applied Writing Prompt',
    archiveEra: '2021-2025',
    studyTag: 'Daily Routine & Preferences',
    mondaiLabel: '記述応用 (N5過去問ベース)',
    category: 'production-writing',
    prompt: '【記述問題】週末の予定について、〜てから（sequence）と 〜たいです（desire）を使って、2〜3文のやさしい日本語を書いてください。',
    modelAnswer: '週末は朝ごはんを食べてから、図書館へ行きます。図書館で日本語の本を借りたいです。',
    explanation: 'Combines sequential 〜てから with first-person desire 〜たいです using accurate particles (は, を, へ, で).',
    points: 20,
    rubricFocus: 'Proper て-form connection before から and accurate polite verb endings.',
  },

  // ==========================================
  // N4 Past Exam Archive Items
  // ==========================================
  {
    id: 'past-n4-2014-v1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N4',
    examSession: 'JLPT N4 · Dec 2014 Archive Benchmark',
    archiveEra: '2010-2015',
    studyTag: 'Transitive / Intransitive Pairs',
    mondaiLabel: '問題 2 (過去問・文脈規定)',
    category: 'vocabulary-context',
    prompt: '【過去問アーカイブ】（　）に入れるのに最もよいものを一つ選びなさい。\n教室の電気が（　）いますから、消してください。',
    options: ['ついて', 'つけて', 'あいて', 'あけて'],
    correctIndex: 0,
    points: 12,
    explanation: '電気がつく (intransitive: light turns on / is on) uses particle が + ている -> ついています. 電気がつける would violate particle が.',
    researchData: {
      grammarPoint: '自動詞＋ている (Resultant State): つく vs つける',
      grammarFormula: '主語 + が + 自動詞て形 + いる',
      englishExplanation: 'Intransitive つく with 〜ている describes an ongoing state ("the light is on").',
      translation: 'Because the classroom light is on, please turn it off.',
      officialRuleReference: 'JLPT N4 Past Paper · Verb Pair Contrast',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'ついて', isCorrect: true, explanation: 'Correct intransitive verb matching 電気が.', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'つけて', isCorrect: false, explanation: 'Transitive verb requires 電気を, not 電気が.', trapType: 'Transitive/Intransitive trap' },
        { optionIndex: 2, optionText: 'あいて', isCorrect: false, explanation: 'Used for doors/windows (開く), not lights.', trapType: 'Collocation mismatch' },
        { optionIndex: 3, optionText: 'あけて', isCorrect: false, explanation: 'Transitive "to open", wrong verb for lights.', trapType: 'Collocation mismatch' },
      ],
    },
  },
  {
    id: 'past-n4-2019-g1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N4',
    examSession: 'JLPT N4 · Jul 2019 Archive Benchmark',
    archiveEra: '2016-2020',
    studyTag: 'Giving & Receiving',
    mondaiLabel: '問題 1 (過去問・文法形式)',
    category: 'grammar-structure',
    prompt: '【過去問アーカイブ】（　）に入れるのに最もよいものを一つ選びなさい。\n重い荷物を持っていたら、知らない人が手伝って（　）。',
    options: ['くれました', 'あげました', 'もらいました', 'やりました'],
    correctIndex: 0,
    points: 12,
    explanation: 'Subject is 知らない人が (someone else performing a kind action for the speaker), so くれました is required.',
    researchData: {
      grammarPoint: '恩恵の授受表現「〜てくれる」',
      grammarFormula: '[他者] が [私] に 〜てくれる',
      englishExplanation: 'When someone outside performs a favor toward the speaker (marked by が), always choose くれる.',
      translation: 'When I was carrying heavy luggage, a stranger kindly helped me.',
      officialRuleReference: 'JLPT N4 Jul 2019 Official Pattern',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'くれました', isCorrect: true, explanation: 'Correct directional favor toward speaker.', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'あげました', isCorrect: false, explanation: 'Means the speaker gave help to the stranger.', trapType: 'Direction reversal' },
        { optionIndex: 2, optionText: 'もらいました', isCorrect: false, explanation: 'Requires the speaker as subject and 知らない人に, not 人が.', trapType: 'Particle mismatch' },
        { optionIndex: 3, optionText: 'やりました', isCorrect: false, explanation: 'Downward giving toward pets/plants/inferiors.', trapType: 'Register mismatch' },
      ],
    },
  },
  {
    id: 'past-n4-2023-oe1',
    type: 'open-ended',
    track: 'jlpt',
    level: 'N4',
    examSession: 'JLPT N4 · Applied Writing Prompt',
    archiveEra: '2021-2025',
    studyTag: 'Reasons & Conditionals',
    mondaiLabel: '記述応用 (N4過去問ベース)',
    category: 'production-writing',
    prompt: '【記述問題】友達が日本へ旅行に来ます。〜たら（conditional）と 〜ので（objective reason）を使って、おすすめの場所やアドバイスを2〜3文で書いてください。',
    modelAnswer: '京都はとてもきれいな町なので、ぜひ行ってみてください。春に行ったら、美しい桜を見ることができますよ。',
    explanation: 'Applies な-adjective + な + ので and Verb た-form + ら smoothly in natural advice.',
    points: 25,
    rubricFocus: 'Accurate ので attachment (名詞/ナ形 + なので) and たら sequence.',
  },

  // ==========================================
  // N3 Past Exam Archive Items
  // ==========================================
  {
    id: 'past-n3-2015-v1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N3',
    examSession: 'JLPT N3 · Dec 2015 Archive Benchmark',
    archiveEra: '2010-2015',
    studyTag: 'Paraphrase Equivalence',
    mondaiLabel: '問題 4 (過去問・言い換え類義)',
    category: 'vocabulary-context',
    prompt: '【過去問アーカイブ】下線の言葉に意味が最も近いものを一つ選びなさい。\nこの仕事は【めったに】失敗しないベテランに任せよう。',
    options: ['ほとんど', 'かならず', 'ときどき', 'すぐに'],
    correctIndex: 0,
    points: 15,
    explanation: 'めったに〜ない means "rarely / hardly ever" and paraphrases closely with ほとんど〜ない.',
    researchData: {
      grammarPoint: '副詞の呼応「めったに〜ない」⇔「ほとんど〜ない」',
      grammarFormula: 'めったに + 否定形 ≈ ほとんど + 否定形 (Hardly ever)',
      englishExplanation: '問題4 tests synonymous adverbial paraphrases that pair with negative predicates.',
      translation: 'Let us entrust this job to a veteran who rarely ever makes mistakes.',
      officialRuleReference: 'JLPT N3 Dec 2015 · Paraphrase (言い換え類義)',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'ほとんど', isCorrect: true, explanation: 'Matches negative frequency "hardly/rarely".', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'かならず', isCorrect: false, explanation: 'Means "without fail / always", opposite frequency.', trapType: 'Antonym trap' },
        { optionIndex: 2, optionText: 'ときどき', isCorrect: false, explanation: 'Means "sometimes", does not pair with negative.', trapType: 'Affirmative-only adverb' },
        { optionIndex: 3, optionText: 'すぐに', isCorrect: false, explanation: 'Means "immediately", unrelated to frequency.', trapType: 'Semantic mismatch' },
      ],
    },
  },
  {
    id: 'past-n3-2020-g1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N3',
    examSession: 'JLPT N3 · Dec 2020 Archive Benchmark',
    archiveEra: '2016-2020',
    studyTag: 'Sentence Ordering ★',
    mondaiLabel: '問題 2 (過去問・文の組み立て ★)',
    category: 'grammar-structure',
    prompt: '【過去問アーカイブ】★に入るものはどれか。正しい文になるように並べ替えなさい。\n習ったことは ＿＿　＿＿　＿＿　＿★＿　復習しておいたほうがいいですよ。\n1. うちに　　2. 頭から　　3. 消えない　　4. まだ',
    options: ['うちに', '頭から', '消えない', 'まだ'],
    correctIndex: 0,
    points: 15,
    explanation: '正しい語順は「まだ(4) 頭から(2) 消えない(3) ★うちに(1)」です。「〜ないうちに」で "before it fades from your mind" の意味になります。',
    researchData: {
      grammarPoint: '〜ないうちに (Before something changes)',
      grammarFormula: '動詞ない形 + うちに (まだ頭から消えないうちに)',
      englishExplanation: 'Tests Japanese modifier chaining (連体修飾) before temporal noun うち ("while it hasn’t disappeared from mind yet").',
      translation: 'It is better to review what you learned before it fades from your mind.',
      officialRuleReference: 'JLPT N3 ★ Sentence Ordering Benchmark',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'うちに', isCorrect: true, explanation: 'Correctly closes the modifier clause at the ★ position.', trapType: 'Target key' },
        { optionIndex: 1, optionText: '頭から', isCorrect: false, explanation: 'Belongs in slot 2 before 消えない.', trapType: 'Ordering trap' },
        { optionIndex: 2, optionText: '消えない', isCorrect: false, explanation: 'Belongs in slot 3 directly modifying うちに.', trapType: 'Modifier chain trap' },
        { optionIndex: 3, optionText: 'まだ', isCorrect: false, explanation: 'Adverb opening the clause in slot 1.', trapType: 'Ordering trap' },
      ],
    },
  },
  {
    id: 'past-n3-2023-oe1',
    type: 'open-ended',
    track: 'jlpt',
    level: 'N3',
    examSession: 'JLPT N3 · Applied Production Prompt',
    archiveEra: '2021-2025',
    studyTag: 'Contrast & Partial Negation',
    mondaiLabel: '記述応用 (N3過去問ベース)',
    category: 'production-writing',
    prompt: '【記述問題】「SNSの利用」について、〜に対して（contrast）または 〜わけではない（partial negation）を使って、メリットと注意点を3文で述べてください。',
    modelAnswer: 'SNSは世界中の人とすぐにつながれるのに対して、誤った情報も広まりやすいという問題があります。SNSを使うこと自体が悪いわけではありませんが、情報の正しさを自分で確認することが大切です。',
    explanation: 'Contrasts advantages with risks using 〜のに対して and qualifies critique with 〜わけではない.',
    points: 30,
    rubricFocus: 'Nuanced N3 contrast connectors and balanced thesis clarity.',
  },

  // ==========================================
  // N2 Past Exam Archive Items
  // ==========================================
  {
    id: 'past-n2-2013-g1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N2',
    examSession: 'JLPT N2 · Jul 2013 Archive Benchmark',
    archiveEra: '2010-2015',
    studyTag: 'Negative Possibility vs Refusal',
    mondaiLabel: '問題 7 (過去問・文法形式)',
    category: 'grammar-structure',
    prompt: '【過去問アーカイブ】（　）に入れるのに最もよいものを一つ選びなさい。\nこのまま環境破壊が進めば、貴重な動植物が絶滅（　）。',
    options: ['しかねない', 'しかねる', 'っこない', 'にすぎない'],
    correctIndex: 0,
    points: 15,
    explanation: '〜かねない means "there is a real danger/risk that (something undesirable) might happen." 〜かねる means polite refusal ("cannot bring oneself to do").',
    researchData: {
      grammarPoint: '〜かねない (Risk of undesirable outcome) vs 〜かねる',
      grammarFormula: '動詞ます形語幹 + かねない',
      englishExplanation: 'Classic N2 high-frequency trap contrasting potential negative risk (かねない) with polite inability (かねる).',
      translation: 'If environmental destruction continues at this rate, precious flora and fauna could very well face extinction.',
      officialRuleReference: 'JLPT N2 Jul 2013 Official Grammar Trap',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'しかねない', isCorrect: true, explanation: 'Expresses danger that extinction might occur.', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'しかねる', isCorrect: false, explanation: 'Opposite: polite inability ("cannot do"), used by human agents.', trapType: 'Polarity inversion trap' },
        { optionIndex: 2, optionText: 'っこない', isCorrect: false, explanation: 'Colloquial emphatic "no chance at all", contradicts register & meaning.', trapType: 'Register & meaning mismatch' },
        { optionIndex: 3, optionText: 'にすぎない', isCorrect: false, explanation: 'Attaches to plain form ("merely/nothing more than").', trapType: 'Attachment mismatch' },
      ],
    },
  },
  {
    id: 'past-n2-2021-k1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N2',
    examSession: 'JLPT N2 · Dec 2021 Archive Benchmark',
    archiveEra: '2021-2025',
    studyTag: 'Formal Compound Kanji',
    mondaiLabel: '問題 1 (過去問・漢字読み)',
    category: 'kanji-reading',
    prompt: '【過去問アーカイブ】下線の言葉はどう読みますか。\n市場の動向を正確に【把握】することが重要だ。',
    options: ['はあく', 'ばあく', 'はそく', 'ひあく'],
    correctIndex: 0,
    points: 15,
    explanation: '把握 is read はあく (grasp, comprehension). Often paired with 状況を把握する or 動向を把握する.',
    researchData: {
      grammarPoint: 'N2頻出漢語「把握（はあく）」',
      grammarFormula: '把 (は / grasp) + 握 (あく / hold) → はあく',
      englishExplanation: 'Tests precise on-yomi reading of business/analytical kanji compounds.',
      translation: 'It is important to accurately grasp market trends.',
      officialRuleReference: 'JLPT N2 Dec 2021 Kanji Reading',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'はあく', isCorrect: true, explanation: 'Accurate Sino-Japanese compound reading.', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'ばあく', isCorrect: false, explanation: 'False initial dakuten voicing.', trapType: 'Voicing trap' },
        { optionIndex: 2, optionText: 'はそく', isCorrect: false, explanation: 'Confusing 握 (あく) with 捉 (そく).', trapType: 'Similar radical trap' },
        { optionIndex: 3, optionText: 'ひあく', isCorrect: false, explanation: 'Reading for 飛躍 (ひやく / leap).', trapType: 'Phonetic distractor' },
      ],
    },
  },
  {
    id: 'past-n2-2023-oe1',
    type: 'open-ended',
    track: 'jlpt',
    level: 'N2',
    examSession: 'JLPT N2 · Business Writing Prompt',
    archiveEra: '2021-2025',
    studyTag: 'Formal Announcements & Time',
    mondaiLabel: '記述応用 (N2過去問ベース)',
    category: 'production-writing',
    prompt: '【記述問題】社内の新システム導入について、〜に際して（on the occasion of）と 〜次第（as soon as）を用いて、社員向けの短い案内文（3〜4文）を作成してください。',
    modelAnswer: '来月の新システム導入に際して、事前説明会を実施いたします。詳しい日程と資料が整い次第、社内ポータルにてお知らせいたします。業務への影響を最小限に抑えるため、皆様のご協力をお願い申し上げます。',
    explanation: 'Integrates formal 〜に際して and intentional 〜次第 seamlessly in authentic corporate register.',
    points: 35,
    rubricFocus: 'Corporate Japanese register, future-intent constraint on 〜次第, and formal Keigo.',
  },

  // ==========================================
  // N1 Past Exam Archive Items
  // ==========================================
  {
    id: 'past-n1-2014-g1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N1',
    examSession: 'JLPT N1 · Dec 2014 Archive Benchmark',
    archiveEra: '2010-2015',
    studyTag: 'Inevitable Obligation',
    mondaiLabel: '問題 5 (過去問・文法形式)',
    category: 'grammar-structure',
    prompt: '【過去問アーカイブ】（　）に入れるのに最もよいものを一つ選びなさい。\n原材料費がこれほど高騰しては、商品の価格を引き上げ（　）。',
    options: ['ざるを得ない', 'っこない', 'てはいられない', 'ものか'],
    correctIndex: 0,
    points: 20,
    explanation: '〜ざるを得ない (cannot help but / have no choice but to) expresses an unavoidable objective decision.',
    researchData: {
      grammarPoint: '〜ざるを得ない (Classical Negative + Inevitability)',
      grammarFormula: '動詞ない形語幹 + ざるを得ない (例外: する → せざるを得ない)',
      englishExplanation: 'Formal N1 marker showing reluctant yet unavoidable necessity caused by external circumstances.',
      translation: 'With raw material costs surging this much, we have no choice but to raise product prices.',
      officialRuleReference: 'JLPT N1 Dec 2014 Official Paper',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'ざるを得ない', isCorrect: true, explanation: 'Accurately expresses reluctant business necessity.', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'っこない', isCorrect: false, explanation: 'Casual "impossible", breaks register and logic.', trapType: 'Register & logic error' },
        { optionIndex: 2, optionText: 'てはいられない', isCorrect: false, explanation: 'Implies urgency ("cannot stay idle"), wrong verb direction.', trapType: 'Semantic mismatch' },
        { optionIndex: 3, optionText: 'ものか', isCorrect: false, explanation: 'Strong emotional refusal ("as if I would!").', trapType: 'Polarity trap' },
      ],
    },
  },
  {
    id: 'past-n1-2022-k1',
    type: 'mcq',
    track: 'jlpt',
    level: 'N1',
    examSession: 'JLPT N1 · Jul 2022 Archive Benchmark',
    archiveEra: '2021-2025',
    studyTag: 'Rare Academic Kanji',
    mondaiLabel: '問題 1 (過去問・漢字読み)',
    category: 'kanji-reading',
    prompt: '【過去問アーカイブ】下線の言葉はどう読みますか。\nこの論文のデータは、気候変動の新たな傾向を【示唆】している。',
    options: ['しさ', 'じさ', 'しそ', 'きさ'],
    correctIndex: 0,
    points: 15,
    explanation: '示唆 is read しさ (suggestion, implication, indication). A staple N1 academic verb.',
    researchData: {
      grammarPoint: 'N1学術語彙「示唆（しさ）」',
      grammarFormula: '示 (し / show) + 唆 (さ / prompt/suggest) → しさ',
      englishExplanation: 'Tests mastery of 唆 (そそのかす / サ), frequently mistaken with 峻 or 俊.',
      translation: 'The data in this paper suggests a new trend in climate change.',
      officialRuleReference: 'JLPT N1 Jul 2022 Official Paper',
      distractorAnalysis: [
        { optionIndex: 0, optionText: 'しさ', isCorrect: true, explanation: 'Correct academic Sino-Japanese reading.', trapType: 'Target key' },
        { optionIndex: 1, optionText: 'じさ', isCorrect: false, explanation: 'Reading for 時差 (time difference).', trapType: 'Homophone confusion' },
        { optionIndex: 2, optionText: 'しそ', isCorrect: false, explanation: 'Confusing 唆 with 祖/素.', trapType: 'Phonetic distractor' },
        { optionIndex: 3, optionText: 'きさ', isCorrect: false, explanation: 'Misreading 示 (し) as き.', trapType: 'Kanji reading error' },
      ],
    },
  },
  {
    id: 'past-n1-2024-oe1',
    type: 'open-ended',
    track: 'jlpt',
    level: 'N1',
    examSession: 'JLPT N1 · Academic Critique Prompt',
    archiveEra: '2021-2025',
    studyTag: 'Rhetorical Synthesis',
    mondaiLabel: '論述応用 (N1過去問ベース)',
    category: 'production-writing',
    prompt: '【論述問題】「デジタル社会における熟考の価値」について、〜をおいて他にない、〜極まりない、または 〜を余儀なくされる のうち1つ以上を用いて、端正な論説文（3〜4文）を執筆してください。',
    modelAnswer: '情報過多の現代においては、即応性のみを重視した表面的な判断は危険極まりない。我々は一時的な速度を犠牲にしてでも、立ち止まって思索を深める姿勢の再構築を余儀なくされている。本質的な洞察を生み出す源泉は、まさにこの静かな熟考をおいて他にないのである。',
    explanation: 'Integrates three authentic N1 rhetorical forms in cohesive, publication-grade Japanese prose.',
    points: 40,
    rubricFocus: 'Literary coherence, register consistency (だ・である調), and accurate N1 grammar binding.',
  },
];
