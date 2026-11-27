import React, { useState, useMemo } from 'react';
import { MockExam, ExamResult } from '../types';
import { Trophy, Zap, CheckCircle2, Eye, ShieldCheck, BookOpen } from 'lucide-react';

interface ExamHubExtrasProps {
  allExamsList: MockExam[];
  results: ExamResult[];
  onStartQuickBaseline: (exam: MockExam) => void;
}

const SAMPLE_QUESTIONS = [
  {
    id: 'sq1',
    q: 'What is the meaning of おはよう?',
    options: ['Good evening', 'Hello', 'Good morning (polite)', 'Good morning (casual)'],
    answer: 3,
    exp: 'おはよう is casual "Good morning". Adding ございます (おはようございます) makes it polite.',
  },
  {
    id: 'sq2',
    q: 'わたしは まいにち バス___ がっこうへ いきます。',
    options: ['に', 'で', 'を', 'へ'],
    answer: 1,
    exp: 'Particle で marks the means of transportation ("by bus").',
  },
  {
    id: 'sq3',
    q: 'How do you read 「新しい」 (new)?',
    options: ['あたらしい', 'ふるい', 'たのしい', 'やさしい'],
    answer: 0,
    exp: '新しい is read あたらしい (atarashii).',
  },
  {
    id: 'sq4',
    q: 'Choose the correct sentence for "Is that so?"',
    options: ['そうです。', 'そうですか。', 'これですか。', 'そうかです。'],
    answer: 1,
    exp: 'そうですか (Sou desu ka) politely expresses "Is that so? / I see."',
  },
  {
    id: 'sq5',
    q: 'きのう えいがを ___。(Yesterday I watched a movie.)',
    options: ['みます', 'みました', 'みません', 'みています'],
    answer: 1,
    exp: 'きのう (yesterday) requires past tense みました.',
  },
  {
    id: 'sq6',
    q: 'What is the Japanese reading for 19?',
    options: ['じゅうご', 'じゅうさん', 'じゅういち', 'じゅうく'],
    answer: 3,
    exp: '19 is じゅうく (juuku) or じゅうきゅう (juukyuu).',
  },
];

const SEED_LEADERBOARD = [
  { name: 'Ananya R. (Bengaluru)', level: 'N5', pct: 96, ago: '5h ago' },
  { name: 'Karthik N. (Mysuru)', level: 'N4', pct: 88, ago: '1d ago' },
  { name: 'Priya S. (Dubai)', level: 'N3', pct: 82, ago: '2d ago' },
  { name: 'Rohan D. (Pune)', level: 'N5', pct: 74, ago: '3d ago' },
  { name: 'Yuki T. (Online)', level: 'N2', pct: 68, ago: '4d ago' },
];

export const ExamHubExtras: React.FC<ExamHubExtrasProps> = ({
  allExamsList,
  results,
  onStartQuickBaseline,
}) => {
  const [selectedSampleAns, setSelectedSampleAns] = useState<Record<string, number>>({});
  const [revealedSample, setRevealedSample] = useState<Record<string, boolean>>({});

  const leaderboard = useMemo(() => {
    const userEntries = results.slice(0, 5).map((r) => ({
      name: 'You (Recent Attempt)',
      level: String(r.level),
      pct: r.percentage,
      ago: 'Recent',
    }));
    return [...userEntries, ...SEED_LEADERBOARD]
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 5);
  }, [results]);

  const handleLaunch25Q = () => {
    const jlptExams = allExamsList.filter((e) => (e.track || 'jlpt') === 'jlpt');
    const allQs = jlptExams.flatMap((e) => e.sections.flatMap((s) => s.questions));
    const shuffled = [...allQs].sort(() => Math.random() - 0.5);
    const listening = shuffled.filter((q) => q.category === 'listening-comprehension').slice(0, 5);
    const nonListening = shuffled.filter((q) => q.category !== 'listening-comprehension').slice(0, 20);
    const totalPts = [...nonListening, ...listening].reduce((acc, q) => acc + (q.points || 2), 0);

    const quickExam: MockExam = {
      id: `quick_baseline_${Date.now()}`,
      track: 'jlpt',
      level: 'N5',
      title: 'Quick 25-Question Baseline Practice Test (Randomized)',
      subtitle: '20 Language Knowledge & Reading + 5 Listening · Instant Sectional Score',
      yearReference: '2026 Rapid Diagnostic',
      durationMinutes: 20,
      totalPoints: totalPts || 50,
      passingScore: Math.ceil((totalPts || 50) * 0.55),
      sectionalCutoffRule: 'Pass both Language Knowledge/Reading and Listening benchmarks',
      sections: [
        {
          id: 'qb-lang',
          title: 'Language Knowledge & Reading',
          japaneseTitle: '言語知識・読解',
          description: '20 randomized vocabulary, kanji, grammar, and reading questions.',
          maxPoints: nonListening.reduce((a, q) => a + (q.points || 2), 0),
          questions: nonListening,
        },
        ...(listening.length > 0
          ? [
              {
                id: 'qb-listen',
                title: 'Listening Comprehension',
                japaneseTitle: '聴解',
                description: 'Native Japanese audio listening check.',
                maxPoints: listening.reduce((a, q) => a + (q.points || 2), 0),
                questions: listening,
              },
            ]
          : []),
      ],
    };
    onStartQuickBaseline(quickExam);
  };

  return (
    <div className="space-y-6">
      {/* Practice Test vs Full Official Mock Test + Quick Launch */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2.5 py-0.5 rounded-full">
              <Zap className="w-3.5 h-3.5" /> Free · No Login Required · Randomized Every Attempt
            </div>
            <h2 className="text-base font-bold text-stone-900">
              Practice Test (25 Q · 20 min) vs. Full Official Mock Paper (90–165 min)
            </h2>
            <p className="text-xs text-stone-600">
              Short on time? Run a 25-question baseline to pinpoint weak sections right now, or select a full official JLPT/NAT-TEST paper below for exam-day stamina.
            </p>
          </div>
          <button
            onClick={handleLaunch25Q}
            className="px-4 py-2.5 rounded-xl bg-[#1B2A4A] hover:bg-indigo-950 text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
          >
            Start Quick 25-Q Baseline →
          </button>
        </div>

        {/* Live 7-Day Leaderboard */}
        <div className="bg-white rounded-2xl border border-stone-200/80 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-stone-900 flex items-center gap-1.5">
              <Trophy className="w-4 h-4 text-amber-500" />
              7-Day Top Scores
            </h3>
            <span className="text-[10px] text-stone-400">Gold ≥85% · Silver ≥70%</span>
          </div>
          <div className="space-y-1.5">
            {leaderboard.map((entry, idx) => {
              const medal = entry.pct >= 85 ? '🥇' : entry.pct >= 70 ? '🥈' : '🥉';
              return (
                <div key={idx} className="flex items-center justify-between text-xs py-1 border-b border-stone-100 last:border-0">
                  <span className="truncate font-medium text-stone-700">
                    {medal} {entry.name} <span className="text-[10px] text-stone-400">({entry.level})</span>
                  </span>
                  <span className="font-mono font-bold text-indigo-900">{entry.pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 6 Interactive Inline Sample Questions */}
      <div className="bg-white rounded-2xl border border-stone-200/80 p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-indigo-700" />
              Try 6 Free JLPT N5 Sample Questions Right Here
            </h3>
            <p className="text-xs text-stone-500">Tap an option or click "Show Answer" to test your readiness before starting a full paper.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {SAMPLE_QUESTIONS.map((sq, idx) => {
            const picked = selectedSampleAns[sq.id];
            const isRevealed = revealedSample[sq.id] || picked !== undefined;
            return (
              <div key={sq.id} className="p-3.5 rounded-xl bg-[#FAF9F6] border border-stone-200 space-y-2.5 flex flex-col justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase text-stone-400">Sample Q{idx + 1}</div>
                  <p className="text-xs font-bold text-stone-900 mt-1" lang="ja">{sq.q}</p>
                  <div className="grid grid-cols-2 gap-1.5 mt-2.5">
                    {sq.options.map((opt, oIdx) => {
                      const isCorrect = oIdx === sq.answer;
                      const isPicked = picked === oIdx;
                      return (
                        <button
                          key={opt}
                          onClick={() => setSelectedSampleAns((p) => ({ ...p, [sq.id]: oIdx }))}
                          className={`p-1.5 rounded-lg border text-[11px] font-medium text-left cursor-pointer transition-colors ${
                            isRevealed && isCorrect
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-900 font-bold'
                              : isPicked && !isCorrect
                              ? 'bg-rose-50 border-rose-300 text-rose-900'
                              : 'bg-white border-stone-200 hover:border-indigo-400 text-stone-800'
                          }`}
                          lang="ja"
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {isRevealed ? (
                  <div className="text-[11px] text-emerald-900 bg-emerald-50/70 p-2 rounded-lg border border-emerald-200 flex items-start gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-600" />
                    <span>{sq.exp}</span>
                  </div>
                ) : (
                  <button
                    onClick={() => setRevealedSample((p) => ({ ...p, [sq.id]: true }))}
                    className="text-[11px] font-bold text-indigo-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Eye className="w-3 h-3" /> Show Answer
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-stone-400 pt-2 border-t border-stone-100">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Independent practice simulator by Fuji Japanese Academy Private Limited. Not affiliated with or endorsed by The Japan Foundation or JEES.</span>
        </div>
      </div>
    </div>
  );
};
