import React, { useMemo, useState } from 'react';
import {
  JLPTLevel,
  MockExam,
  ExamSection,
  ExamQuestion,
  QuestionCategory,
  QuestionBankItem,
} from '../types';
import { jlptReadinessGuides, pastJlptExamArchive } from '../data/jlptReadinessData';
import { grammarStudyList, kanjiStudyList } from '../data/studyMaterialsData';
import { playJapaneseAudio } from '../utils/audioSpeech';
import {
  Sparkles,
  BookOpen,
  History,
  CheckCircle2,
  Clock,
  Layers,
  Volume2,
  AlertTriangle,
  Play,
  Sliders,
  Check,
  Target,
  FileText,
  GraduationCap,
} from 'lucide-react';

interface MockExamGeneratorViewProps {
  selectedLevel: JLPTLevel;
  onSelectLevel: (lvl: JLPTLevel) => void;
  questionBank: QuestionBankItem[];
  onCreateExam: (exam: MockExam) => void;
  onStartExam: (exam: MockExam) => void;
  onOpenStudyMaterials?: (level: JLPTLevel) => void;
}

const CATEGORY_OPTIONS: { id: QuestionCategory; label: string; jpLabel: string }[] = [
  { id: 'kanji-reading', label: 'Kanji Reading', jpLabel: '漢字読み' },
  { id: 'vocabulary-context', label: 'Vocabulary & Paraphrase', jpLabel: '語彙・文脈' },
  { id: 'grammar-structure', label: 'Grammar & Ordering ★', jpLabel: '文法・並べ替え' },
  { id: 'reading-comprehension', label: 'Reading Passages', jpLabel: '読解' },
  { id: 'listening-comprehension', label: 'Listening Dialogues', jpLabel: '聴解' },
];

const PAST_EXAM_ERAS = [
  { id: 'Multi-Year Past JLPT Benchmark', label: 'Multi-Year Mix (2010–2025)' },
  { id: '2010–2015 Classic JLPT Archive', label: '2010–2015 Classic Era' },
  { id: '2016–2020 Modern Standard Archive', label: '2016–2020 Modern Standard' },
  { id: '2021–2025 Recent Official Pattern', label: '2021–2025 Recent Official' },
];

export const MockExamGeneratorView: React.FC<MockExamGeneratorViewProps> = ({
  selectedLevel,
  onSelectLevel,
  questionBank,
  onCreateExam,
  onStartExam,
  onOpenStudyMaterials,
}) => {
  const levels: JLPTLevel[] = ['N5', 'N4', 'N3', 'N2', 'N1'];

  // Builder controls
  const [pastExamEra, setPastExamEra] = useState<string>(PAST_EXAM_ERAS[0].id);
  const [mcqCount, setMcqCount] = useState<number>(6);
  const [openEndedCount, setOpenEndedCount] = useState<number>(2);
  const [focusCategories, setFocusCategories] = useState<QuestionCategory[]>([
    'kanji-reading',
    'vocabulary-context',
    'grammar-structure',
    'reading-comprehension',
  ]);
  const [includePastArchive, setIncludePastArchive] = useState<boolean>(true);
  const [topicTheme, setTopicTheme] = useState<string>('Official Past Paper Readiness & High-Trap Patterns');

  // Study material integration states
  const [activeReadinessTab, setActiveReadinessTab] = useState<'blueprint' | 'materials' | 'archive'>('materials');
  const [pinnedGrammarIds, setPinnedGrammarIds] = useState<string[]>([]);
  const [pinnedKanjiIds, setPinnedKanjiIds] = useState<string[]>([]);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  // Generation state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [lastGeneratedExam, setLastGeneratedExam] = useState<MockExam | null>(null);

  const guide = jlptReadinessGuides[selectedLevel];

  const levelGrammar = useMemo(
    () => grammarStudyList.filter((g) => g.level === selectedLevel),
    [selectedLevel]
  );

  const levelKanji = useMemo(
    () => kanjiStudyList.filter((k) => k.level === selectedLevel),
    [selectedLevel]
  );

  const levelPastArchive = useMemo(
    () => pastJlptExamArchive.filter((q) => q.level === selectedLevel),
    [selectedLevel]
  );

  const levelBankQuestions = useMemo(
    () =>
      questionBank.filter(
        (q) => q.level === selectedLevel && q.approvalStatus !== 'rejected'
      ),
    [questionBank, selectedLevel]
  );

  const toggleCategory = (cat: QuestionCategory) => {
    setFocusCategories((prev) => {
      if (prev.includes(cat)) {
        return prev.length > 1 ? prev.filter((c) => c !== cat) : prev;
      }
      return [...prev, cat];
    });
  };

  const togglePinnedGrammar = (id: string) => {
    setPinnedGrammarIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const togglePinnedKanji = (id: string) => {
    setPinnedKanjiIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const normalizeGeneratedExam = (
    rawSections: Array<{
      title: string;
      japaneseTitle: string;
      description: string;
      questions: any[];
    }>,
    metadata: {
      title: string;
      subtitle: string;
      yearReference: string;
      durationMinutes: number;
    },
    pastQuestionsToBlend: ExamQuestion[]
  ): MockExam => {
    const levelPassScores: Record<JLPTLevel, number> = {
      N5: 80,
      N4: 90,
      N3: 95,
      N2: 90,
      N1: 100,
    };

    const ts = Date.now();
    const clonedSections: ExamSection[] = rawSections
      .filter((s) => Array.isArray(s.questions) && s.questions.length > 0)
      .map((s, sIdx) => ({
        id: `gen-${selectedLevel.toLowerCase()}-s${sIdx + 1}-${ts}`,
        title: s.title,
        japaneseTitle: s.japaneseTitle || '試験セクション',
        description: s.description || `JLPT ${selectedLevel} practice assessment section`,
        maxPoints: 60,
        passingScore: 19,
        minPassPercentage: 31.6,
        questions: s.questions.map((q, qIdx) => ({
          id: q.id || `gen-${selectedLevel.toLowerCase()}-s${sIdx + 1}-q${qIdx + 1}-${ts}`,
          type: q.type === 'open-ended' ? 'open-ended' : 'mcq',
          track: 'jlpt',
          level: selectedLevel,
          mondaiLabel: q.mondaiLabel || (q.type === 'open-ended' ? '記述応用問題' : `問題 ${qIdx + 1}`),
          category: q.category || 'grammar-structure',
          prompt: q.prompt,
          promptFurigana: q.promptFurigana || undefined,
          readingPassage: q.readingPassage || undefined,
          listeningScript: q.listeningScript || undefined,
          audioText: q.audioText || q.listeningScript || undefined,
          options: q.type === 'open-ended' ? undefined : (q.options || ['1', '2', '3', '4']).slice(0, 4),
          correctIndex:
            q.type === 'open-ended'
              ? undefined
              : typeof q.correctIndex === 'number'
              ? Math.min(3, Math.max(0, q.correctIndex))
              : 0,
          modelAnswer: q.modelAnswer || undefined,
          explanation: q.explanation || 'Official JLPT Answer Key & Linguistic Commentary.',
          points: 10,
          rubricFocus: q.rubricFocus || undefined,
          researchData: q.researchData || undefined,
        })),
      }));

    // Blend selected curated previous JLPT archive questions into matching sections
    if (pastQuestionsToBlend.length > 0 && clonedSections.length > 0) {
      pastQuestionsToBlend.forEach((pq, idx) => {
        const clonedQ: ExamQuestion = {
          ...pq,
          id: `${pq.id}-blend-${ts}-${idx}`,
        };

        if (clonedQ.type === 'open-ended') {
          const openSection =
            clonedSections.find((s) =>
              s.questions.some((q) => q.type === 'open-ended')
            ) || clonedSections[clonedSections.length - 1];
          openSection.questions.unshift(clonedQ);
        } else if (
          clonedQ.category === 'reading-comprehension' ||
          clonedQ.category === 'listening-comprehension'
        ) {
          const compSection = clonedSections[1] || clonedSections[0];
          compSection.questions.unshift(clonedQ);
        } else {
          clonedSections[0].questions.unshift(clonedQ);
        }
      });
    }

    // Scale points accurately so every section totals 60 points (or proportionally when < 3 sections)
    const numSections = Math.max(1, clonedSections.length);
    const totalPoints = numSections * 60;
    const officialPassRatio = levelPassScores[selectedLevel] / 180;
    const scaledPassingScore = Math.round(totalPoints * officialPassRatio);

    clonedSections.forEach((section) => {
      const qCount = Math.max(1, section.questions.length);
      const basePts = Math.floor(60 / qCount);
      let remainder = 60 - basePts * qCount;

      section.questions.forEach((q) => {
        q.points = basePts + (remainder > 0 ? 1 : 0);
        if (remainder > 0) remainder--;
      });

      section.maxPoints = 60;
      section.passingScore = 19;
      section.minPassPercentage = 31.6;
    });

    return {
      id: `exam-gen-${selectedLevel.toLowerCase()}-${ts}`,
      track: 'jlpt',
      level: selectedLevel,
      equivalentLevelLabel: `Generated JLPT ${selectedLevel} (${guide.cefrEquivalent}) · Past Archive + Mixed Production`,
      title: metadata.title,
      subtitle: metadata.subtitle,
      yearReference: metadata.yearReference,
      durationMinutes: metadata.durationMinutes || Math.max(20, (mcqCount + openEndedCount * 2) * 3),
      totalPoints,
      passingScore: scaledPassingScore,
      sectionalCutoffRule: `Official ${selectedLevel} Rule: ≥ 19/60 per section and ≥ ${scaledPassingScore}/${totalPoints} total points.`,
      sections: clonedSections,
    };
  };

  // Generate full mock exam using Gemini AI + Previous JLPT Exam Archive + Study Materials
  const handleGenerateWithAI = async () => {
    setIsGenerating(true);
    setGenerationError(null);

    try {
      const selectedPatterns = levelGrammar
        .filter((g) => pinnedGrammarIds.includes(g.id))
        .map((g) => `${g.pattern} (${g.meaning})`);
      const selectedKanjiList = levelKanji
        .filter((k) => pinnedKanjiIds.includes(k.id))
        .map((k) => `${k.kanji} [${k.onyomi}/${k.kunyomi}: ${k.meaning}]`);

      // Reserve up to 2 curated previous JLPT archive questions if toggled on
      const archiveToBlend = includePastArchive ? levelPastArchive.slice(0, 2) : [];
      const pastMcqBlendCount = archiveToBlend.filter((q) => q.type === 'mcq').length;
      const pastOpenBlendCount = archiveToBlend.filter((q) => q.type === 'open-ended').length;

      const aiMcqCount = Math.max(2, mcqCount - pastMcqBlendCount);
      const aiOpenEndedCount = Math.max(1, openEndedCount - pastOpenBlendCount);

      const response = await fetch('/api/ai/generate-mock-exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          level: selectedLevel,
          pastExamEra,
          mcqCount: aiMcqCount,
          openEndedCount: aiOpenEndedCount,
          focusCategories,
          topicTheme,
          pinnedStudyPatterns:
            selectedPatterns.length > 0
              ? selectedPatterns
              : levelGrammar.slice(0, 3).map((g) => `${g.pattern} (${g.meaning})`),
          pinnedKanji:
            selectedKanjiList.length > 0
              ? selectedKanjiList
              : levelKanji.slice(0, 3).map((k) => `${k.kanji} (${k.meaning})`),
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.generatedExam) {
        throw new Error(
          data.error || 'Unable to generate exam with Gemini AI. Check server configuration or use Archive Builder.'
        );
      }

      const raw = data.generatedExam;
      const builtExam = normalizeGeneratedExam(
        raw.sections || [],
        {
          title: raw.title || `JLPT ${selectedLevel} Custom AI & Past-Archive Mock Exam`,
          subtitle:
            raw.subtitle ||
            `Mixed MCQ & Open-Ended Practice · ${topicTheme}`,
          yearReference:
            raw.yearReference || `${pastExamEra} · Gemini AI + Study Deck Integration`,
          durationMinutes: raw.durationMinutes || Math.max(20, (mcqCount + openEndedCount * 2) * 3),
        },
        archiveToBlend
      );

      onCreateExam(builtExam);
      setLastGeneratedExam(builtExam);
    } catch (err: any) {
      setGenerationError(err?.message || 'Exam generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  // Instant Offline / Archive-Only Mock Exam Assembler
  const handleBuildFromArchive = () => {
    setGenerationError(null);

    const archiveMcqs = levelPastArchive.filter((q) => q.type === 'mcq');
    const archiveOpen = levelPastArchive.filter((q) => q.type === 'open-ended');
    const bankMcqs: ExamQuestion[] = levelBankQuestions
      .filter((b) => focusCategories.includes(b.category))
      .map((b) => ({
        id: `bank-${b.id}`,
        type: 'mcq',
        track: 'jlpt',
        level: b.level,
        mondaiLabel: b.mondaiLabel,
        category: b.category,
        prompt: b.prompt,
        promptFurigana: b.promptFurigana,
        readingPassage: b.readingPassage,
        listeningScript: b.listeningScript,
        audioText: b.audioText,
        options: b.options,
        correctIndex: b.correctIndex,
        explanation: b.explanation,
        points: b.points,
        rubricFocus: b.rubricFocus,
        researchData: b.researchData,
      }));

    const combinedMcqs = [...archiveMcqs, ...bankMcqs];
    const selectedMcqs = combinedMcqs.slice(0, Math.max(2, mcqCount));

    // Build open-ended questions tailored to pinned study materials
    const pinnedGrammarObjects = levelGrammar.filter((g) => pinnedGrammarIds.includes(g.id));
    const studyPromptsSource = pinnedGrammarObjects.length > 0 ? pinnedGrammarObjects : levelGrammar;

    const generatedOpenEnded: ExamQuestion[] = [];
    if (archiveOpen.length > 0) {
      generatedOpenEnded.push(archiveOpen[0]);
    }
    studyPromptsSource.slice(0, Math.max(0, openEndedCount - generatedOpenEnded.length)).forEach((g, idx) => {
      generatedOpenEnded.push({
        id: `oe-study-${selectedLevel}-${idx}-${Date.now()}`,
        type: 'open-ended',
        track: 'jlpt',
        level: selectedLevel,
        mondaiLabel: `記述応用 (${selectedLevel} Study Deck Integration)`,
        category: 'production-writing',
        prompt: `【記述問題】研究教材の文法「${g.pattern}」（意味：${g.meaning}）を使って、自然な${selectedLevel}レベルの日本語の文を2〜3文作成してください。\n接続ルール：${g.structure}`,
        modelAnswer: g.exampleJp,
        explanation: `${g.notes} ${g.nuance || ''}`.trim(),
        points: 20,
        rubricFocus: `Accurate structure (${g.structure}) and appropriate register for JLPT ${selectedLevel}.`,
      });
    });

    const s1Questions = selectedMcqs.filter(
      (q) =>
        q.category === 'kanji-reading' ||
        q.category === 'vocabulary-context' ||
        q.category === 'grammar-structure'
    );
    const s2Questions = selectedMcqs.filter(
      (q) =>
        q.category === 'reading-comprehension' ||
        q.category === 'listening-comprehension'
    );

    const sections: {
      title: string;
      japaneseTitle: string;
      description: string;
      questions: ExamQuestion[];
    }[] = [
      {
        title: 'Section 1: Language Knowledge (Past Archive & Study Focus)',
        japaneseTitle: '言語知識（文字・語彙・文法）',
        description: `Authentic JLPT ${selectedLevel} past-paper kanji, vocabulary, and grammar items.`,
        questions: s1Questions.length > 0 ? s1Questions : selectedMcqs.slice(0, 2),
      },
    ];

    if (s2Questions.length > 0) {
      sections.push({
        title: 'Section 2: Reading & Listening Comprehension',
        japaneseTitle: '読解・聴解セクション',
        description: `Passage analysis and comprehension drills for JLPT ${selectedLevel}.`,
        questions: s2Questions,
      });
    }

    sections.push({
      title: 'Section 3: Open-Ended Applied Production (AI Graded)',
      japaneseTitle: '記述・実践応用（AI個別添削）',
      description: `Compose original Japanese responses applying researched ${selectedLevel} study patterns.`,
      questions: generatedOpenEnded,
    });

    const builtExam = normalizeGeneratedExam(
      sections,
      {
        title: `JLPT ${selectedLevel} Past Archive & Study Deck Mock Exam`,
        subtitle: `Curated Previous JLPT Questions + Integrated ${selectedLevel} Open-Ended Drills`,
        yearReference: `${pastExamEra} · Verified Archive Assembly`,
        durationMinutes: Math.max(20, (selectedMcqs.length + generatedOpenEnded.length * 2) * 3),
      },
      []
    );

    onCreateExam(builtExam);
    setLastGeneratedExam(builtExam);
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
      {/* Studio Top Bar */}
      <div className="p-6 sm:p-8 border-b border-stone-200 bg-gradient-to-br from-stone-50 via-white to-indigo-50/40 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-900">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-indigo-100 text-indigo-950">
                <Sparkles className="w-3.5 h-3.5" />
                JLPT Mock Exam Generator
              </span>
              <span className="text-stone-400">·</span>
              <span className="text-stone-600">All Levels N5–N1</span>
              <span className="text-stone-400">·</span>
              <span className="text-stone-600">Past Exam Archive + Mixed MCQ & Open-Ended</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-stone-900 tracking-tight">
              Custom JLPT Exam Builder & Test Readiness Studio
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 max-w-3xl">
              Generate authentic JLPT mock exams calibrated to official N5–N1 blueprints, blend verified questions from previous JLPT papers, and integrate level-specific study materials directly into your test.
            </p>
          </div>

          {/* N5–N1 Level Pill Switcher */}
          <div className="flex items-center gap-1.5 bg-stone-100 p-1.5 rounded-xl border border-stone-200 shrink-0 self-start">
            {levels.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => {
                  onSelectLevel(lvl);
                  setPinnedGrammarIds([]);
                  setPinnedKanjiIds([]);
                }}
                className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  selectedLevel === lvl
                    ? 'bg-indigo-900 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900 hover:bg-stone-200/70'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Official Level Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-white border border-stone-200">
            <div className="text-[11px] text-stone-500">Proficiency Tier</div>
            <div className="font-bold text-stone-900 mt-0.5">
              JLPT {guide.level} ({guide.cefrEquivalent})
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white border border-stone-200">
            <div className="text-[11px] text-stone-500">Official Pass Mark</div>
            <div className="font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
              {guide.passingScore} / {guide.maxScore} pts
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white border border-stone-200">
            <div className="text-[11px] text-stone-500">Target Kanji</div>
            <div className="font-bold font-mono tabular-nums text-stone-900 mt-0.5">
              ~{guide.targetKanjiCount.toLocaleString()} kanji
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white border border-stone-200">
            <div className="text-[11px] text-stone-500">Target Vocabulary</div>
            <div className="font-bold font-mono tabular-nums text-stone-900 mt-0.5">
              ~{guide.targetVocabCount.toLocaleString()} words
            </div>
          </div>
          <div className="p-3 rounded-xl bg-white border border-stone-200 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-stone-500">Official Exam Time</div>
            <div className="font-bold font-mono tabular-nums text-stone-900 mt-0.5">
              {guide.officialDurationMinutes} mins
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Generator & Readiness Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-stone-200">
        {/* Left Column (5 cols): Exam Generator Configuration */}
        <div className="lg:col-span-5 p-6 space-y-5 bg-stone-50/40">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-900" />
              <span>Configure Generated Mock Exam</span>
            </h3>
            <span className="text-[11px] font-mono text-stone-500">
              {mcqCount} MCQ + {openEndedCount} Open-Ended
            </span>
          </div>

          {/* Past Exam Era Selector */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-stone-700">
              Previous JLPT Exam Benchmark Style
            </label>
            <select
              value={pastExamEra}
              onChange={(e) => setPastExamEra(e.target.value)}
              className="w-full p-2.5 text-xs bg-white border border-stone-300 rounded-xl focus:outline-none focus:border-indigo-900 font-medium text-stone-800"
            >
              {PAST_EXAM_ERAS.map((era) => (
                <option key={era.id} value={era.id}>
                  {era.label}
                </option>
              ))}
            </select>
          </div>

          {/* Question Mix Sliders */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-stone-700">MCQ Count</span>
                <span className="font-mono font-bold text-indigo-900">{mcqCount}</span>
              </div>
              <input
                type="range"
                min={4}
                max={10}
                value={mcqCount}
                onChange={(e) => setMcqCount(Number(e.target.value))}
                className="w-full accent-indigo-900 cursor-pointer"
              />
              <div className="text-[10px] text-stone-400">Kanji, Vocab, Grammar, Reading</div>
            </div>

            <div className="p-3 bg-white rounded-xl border border-stone-200 space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-stone-700">Open-Ended</span>
                <span className="font-mono font-bold text-emerald-700">{openEndedCount}</span>
              </div>
              <input
                type="range"
                min={1}
                max={4}
                value={openEndedCount}
                onChange={(e) => setOpenEndedCount(Number(e.target.value))}
                className="w-full accent-emerald-700 cursor-pointer"
              />
              <div className="text-[10px] text-stone-400">Japanese Written Production</div>
            </div>
          </div>

          {/* Skill Category Checkboxes */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-stone-700">
              Section & Question Types to Include
            </span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_OPTIONS.map((cat) => {
                const active = focusCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? 'bg-indigo-900 text-white border-indigo-900 shadow-xs'
                        : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <span>{cat.label}</span>
                    <span className={`text-[10px] ${active ? 'text-indigo-200' : 'text-stone-400'}`}>
                      {cat.jpLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Include Previous JLPT Archive Toggle */}
          <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-stone-200 cursor-pointer hover:border-stone-300 transition-colors">
            <input
              type="checkbox"
              checked={includePastArchive}
              onChange={(e) => setIncludePastArchive(e.target.checked)}
              className="mt-0.5 accent-indigo-900 rounded cursor-pointer"
            />
            <div className="text-xs">
              <div className="font-semibold text-stone-900">
                Blend Official Previous JLPT Exam Questions
              </div>
              <div className="text-[11px] text-stone-500 mt-0.5">
                Embeds curated {selectedLevel} past-paper archive benchmarks ({levelPastArchive.length} verified available) alongside fresh AI questions.
              </div>
            </div>
          </label>

          {/* Topic & Pinned Study Materials Summary */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-stone-700">
              Study Focus / Custom Exam Theme
            </label>
            <input
              type="text"
              value={topicTheme}
              onChange={(e) => setTopicTheme(e.target.value)}
              placeholder="e.g. Keigo Emails, Conditional Traps, Newspaper Reading"
              className="w-full p-2.5 text-xs bg-white border border-stone-300 rounded-xl focus:outline-none focus:border-indigo-900 text-stone-800"
            />
            {(pinnedGrammarIds.length > 0 || pinnedKanjiIds.length > 0) && (
              <div className="text-[11px] text-indigo-900 bg-indigo-50 px-2.5 py-1.5 rounded-lg border border-indigo-200 font-medium">
                Pinned Study Materials: {pinnedGrammarIds.length} grammar pattern(s), {pinnedKanjiIds.length} kanji will be targeted in this exam.
              </div>
            )}
          </div>

          {/* Error Notice */}
          {generationError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div className="space-y-1">
                <p className="font-semibold">AI Generation Notice</p>
                <p>{generationError}</p>
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={handleGenerateWithAI}
              disabled={isGenerating}
              className="w-full py-3 px-4 rounded-xl bg-indigo-900 hover:bg-indigo-800 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
            >
              <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>
                {isGenerating
                  ? `Synthesizing JLPT ${selectedLevel} Mock Exam...`
                  : `Generate AI + Past-Archive JLPT ${selectedLevel} Exam`}
              </span>
            </button>

            <button
              type="button"
              onClick={handleBuildFromArchive}
              disabled={isGenerating}
              className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-300 text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              <History className="w-3.5 h-3.5 text-stone-600" />
              <span>Instant Build from Verified Past JLPT Archive & Question Bank</span>
            </button>
          </div>

          {/* Newly Generated Exam Preview Banner */}
          {lastGeneratedExam && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>JLPT {lastGeneratedExam.level} Exam Ready</span>
                  </div>
                  <h4 className="text-sm font-bold text-stone-900 mt-0.5">
                    {lastGeneratedExam.title}
                  </h4>
                  <p className="text-[11px] text-stone-600 mt-0.5">
                    {lastGeneratedExam.sections.length} Sections ·{' '}
                    {lastGeneratedExam.sections.reduce((acc, s) => acc + s.questions.length, 0)} Questions (
                    {lastGeneratedExam.sections.reduce(
                      (acc, s) => acc + s.questions.filter((q) => q.type === 'mcq').length,
                      0
                    )}{' '}
                    MCQ,{' '}
                    {lastGeneratedExam.sections.reduce(
                      (acc, s) => acc + s.questions.filter((q) => q.type === 'open-ended').length,
                      0
                    )}{' '}
                    Open-Ended) · {lastGeneratedExam.durationMinutes} mins
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onStartExam(lastGeneratedExam)}
                className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Launch Generated Exam Now (Timed / Study Mode)</span>
              </button>
            </div>
          )}
        </div>

        {/* Right Column (7 cols): Integrated Level Study Materials & Readiness Research */}
        <div className="lg:col-span-7 p-6 space-y-5">
          {/* Sub-tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
            <div className="flex items-center gap-1 bg-stone-100 p-1 rounded-lg border border-stone-200 text-xs">
              <button
                type="button"
                onClick={() => setActiveReadinessTab('materials')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeReadinessTab === 'materials'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{selectedLevel} Study Materials</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveReadinessTab('archive')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeReadinessTab === 'archive'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Past Exam Archive ({levelPastArchive.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveReadinessTab('blueprint')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeReadinessTab === 'blueprint'
                    ? 'bg-white text-stone-900 shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                <span>Test Readiness Blueprint</span>
              </button>
            </div>

            {onOpenStudyMaterials && (
              <button
                type="button"
                onClick={() => onOpenStudyMaterials(selectedLevel)}
                className="text-xs font-semibold text-indigo-900 hover:underline cursor-pointer"
              >
                Open Full {selectedLevel} Study Deck →
              </button>
            )}
          </div>

          {/* Tab 1: Integrated Level Study Materials (Pin directly to generated exam) */}
          {activeReadinessTab === 'materials' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs">
                <p className="text-stone-600">
                  Review researched <strong>JLPT {selectedLevel}</strong> grammar & kanji below. Click <strong>Pin to Exam</strong> to force the generator to test specific patterns.
                </p>
              </div>

              {/* Grammar Study Cards */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  High-Yield {selectedLevel} Grammar Patterns ({levelGrammar.length})
                </h4>
                <div className="grid grid-cols-1 gap-2.5 max-h-[300px] overflow-y-auto pr-1">
                  {levelGrammar.map((g) => {
                    const isPinned = pinnedGrammarIds.includes(g.id);
                    return (
                      <div
                        key={g.id}
                        className={`p-3.5 rounded-xl border transition-all ${
                          isPinned
                            ? 'bg-indigo-50/70 border-indigo-300'
                            : 'bg-stone-50/60 border-stone-200 hover:border-stone-300'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-stone-900">{g.pattern}</span>
                              <span className="text-[11px] font-mono text-stone-500">
                                {g.structure}
                              </span>
                            </div>
                            <p className="text-xs text-stone-700 mt-0.5">{g.meaning}</p>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => playJapaneseAudio(g.exampleJp, 0.9)}
                              className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-600 hover:text-indigo-900 cursor-pointer"
                              title="Play Japanese example audio"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePinnedGrammar(g.id)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                                isPinned
                                  ? 'bg-indigo-900 text-white border-indigo-900'
                                  : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                              }`}
                            >
                              {isPinned ? '✓ Pinned' : '+ Pin to Exam'}
                            </button>
                          </div>
                        </div>
                        <div className="mt-2 pt-2 border-t border-stone-200/60 text-xs text-stone-600">
                          <span className="font-medium text-stone-800">{g.exampleJp}</span> — {g.exampleEn}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Kanji Study Cards */}
              <div className="space-y-2.5 pt-1">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Target {selectedLevel} Kanji & Compounds ({levelKanji.length})
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {levelKanji.map((k) => {
                    const isPinned = pinnedKanjiIds.includes(k.id);
                    return (
                      <div
                        key={k.id}
                        className={`p-3 rounded-xl border transition-all flex flex-col justify-between gap-2 ${
                          isPinned
                            ? 'bg-indigo-50/70 border-indigo-300'
                            : 'bg-stone-50/60 border-stone-200'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2.5">
                            <span className="text-2xl font-bold font-serif text-stone-900 bg-white w-10 h-10 rounded-lg border border-stone-200 flex items-center justify-center">
                              {k.kanji}
                            </span>
                            <div className="text-[11px]">
                              <div className="font-bold text-stone-900">{k.meaning}</div>
                              <div className="text-stone-500 font-mono">
                                {k.onyomi} / {k.kunyomi}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] text-stone-600 space-y-0.5">
                          {k.examples.slice(0, 2).map((ex, idx) => (
                            <div key={idx} className="truncate">
                              <span className="font-semibold text-stone-800">{ex.word}</span> ({ex.reading})
                            </div>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => togglePinnedKanji(k.id)}
                          className={`w-full py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                            isPinned
                              ? 'bg-indigo-900 text-white border-indigo-900'
                              : 'bg-white text-stone-700 border-stone-300 hover:bg-stone-100'
                          }`}
                        >
                          {isPinned ? '✓ Pinned to Exam' : '+ Pin Kanji'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Previous JLPT Exam Archive Browser */}
          {activeReadinessTab === 'archive' && (
            <div className="space-y-3">
              <p className="text-xs text-stone-600">
                Sample benchmark questions from previous official JLPT {selectedLevel} papers (MCQ & Open-Ended). When <strong>Blend Official Previous JLPT Exam Questions</strong> is checked, these verified items are embedded alongside new AI questions.
              </p>

              <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
                {levelPastArchive.map((pq) => (
                  <div
                    key={pq.id}
                    className="p-4 rounded-xl border border-stone-200 bg-stone-50/60 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-950 font-bold">
                          {pq.examSession}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-stone-200/80 text-stone-700 font-semibold">
                          {pq.type === 'open-ended' ? 'Open-Ended' : 'MCQ'}
                        </span>
                      </div>
                      <span className="font-mono text-stone-500">{pq.mondaiLabel}</span>
                    </div>

                    <p className="text-xs sm:text-sm font-medium text-stone-900 whitespace-pre-wrap">
                      {pq.prompt}
                    </p>

                    {pq.options && (
                      <div className="grid grid-cols-2 gap-1.5 text-xs">
                        {pq.options.map((opt, idx) => (
                          <div
                            key={idx}
                            className={`px-2.5 py-1.5 rounded-lg border ${
                              idx === pq.correctIndex
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 font-semibold'
                                : 'bg-white border-stone-200 text-stone-600'
                            }`}
                          >
                            {idx + 1}. {opt}
                          </div>
                        ))}
                      </div>
                    )}

                    {pq.modelAnswer && (
                      <div className="p-2.5 rounded-lg bg-white border border-stone-200 text-xs text-stone-700">
                        <span className="font-bold text-emerald-800">Model Response: </span>
                        {pq.modelAnswer}
                      </div>
                    )}

                    <div className="text-[11px] text-stone-600 pt-1">
                      <span className="font-semibold text-stone-800">Key Takeaway: </span>
                      {pq.explanation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Tab 3: Test Readiness Blueprint & Interactive Checklist */}
          {activeReadinessTab === 'blueprint' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-stone-900">{guide.title}</span>
                  <span className="font-mono text-stone-500">{guide.targetStudyHours}</span>
                </div>
                <p className="text-xs text-stone-600 leading-relaxed">{guide.description}</p>
                <p className="text-[11px] font-medium text-indigo-900 pt-1">
                  Cutoff Rule: {guide.sectionalCutoffRule}
                </p>
              </div>

              {/* Section Timing & Pacing */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-stone-400">
                  Section Timing & Exam-Day Pacing Strategy
                </h4>
                <div className="space-y-2">
                  {guide.sectionPacing.map((sec, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl border border-stone-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="font-bold text-stone-900">{sec.sectionTitle}</div>
                        <div className="text-stone-600">{sec.focusTips}</div>
                      </div>
                      <div className="shrink-0 text-right font-mono">
                        <div className="font-bold text-indigo-900">{sec.officialMinutes} mins</div>
                        <div className="text-[10px] text-stone-500">{sec.cutoffPoints}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Common Traps & Interactive Readiness Checklist */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-200/80 space-y-2">
                  <h4 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                    <span>Top {selectedLevel} Exam Traps</span>
                  </h4>
                  <ul className="space-y-1.5 text-xs text-stone-700">
                    {guide.commonExamTraps.map((trap, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span className="text-amber-600 font-bold">•</span>
                        <span>{trap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/80 space-y-2">
                  <h4 className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                    <GraduationCap className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{selectedLevel} Readiness Checklist</span>
                  </h4>
                  <div className="space-y-1.5">
                    {guide.readinessChecklist.map((item, idx) => {
                      const key = `${selectedLevel}-${idx}`;
                      const checked = !!checkedItems[key];
                      return (
                        <label
                          key={key}
                          className="flex items-start gap-2 text-xs text-stone-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setCheckedItems((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                            className="mt-0.5 accent-emerald-700 rounded cursor-pointer"
                          />
                          <span className={checked ? 'line-through text-stone-400' : ''}>
                            {item}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
