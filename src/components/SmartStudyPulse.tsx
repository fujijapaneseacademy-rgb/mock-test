import React, { useMemo, useState } from 'react';
import { Volume2, Sparkles, Compass, PenTool, Play, ArrowRight, BrainCircuit, Target } from 'lucide-react';
import { JLPTLevel, SRSCard } from '../types';
import { playJapaneseAudio, JLPT_LEVEL_SPEED } from '../utils/audioSpeech';

interface SmartStudyPulseProps {
  selectedLevel: JLPTLevel;
  cards: SRSCard[];
  dueCount: number;
  overallReadiness: number;
  vocabReadiness: number;
  grammarReadiness: number;
  readingReadiness: number;
  onStartSRS: () => void;
  onStartExam: () => void;
  onOpenKanjiTrace?: (kanji?: string) => void;
  onOpenKanjiAnimation?: (kanji?: string) => void;
}

const LEVEL_KANJI_FALLBACK: Record<JLPTLevel, { kanji: string; reading: string; meaning: string; example: string }> = {
  N5: { kanji: '桜', reading: 'さくら (sakura)', meaning: 'Cherry Blossom', example: '春に桜が咲きます。' },
  N4: { kanji: '経験', reading: 'けいけん (keiken)', meaning: 'Experience', example: '日本での経験は貴重です。' },
  N3: { kanji: '努力', reading: 'どりょく (doryoku)', meaning: 'Effort / Endeavor', example: '毎日の努力が実を結びます。' },
  N2: { kanji: '達成', reading: 'たっせい (tassei)', meaning: 'Achievement', example: '目標を達成しました。' },
  N1: { kanji: '挑戦', reading: 'ちょうせん (chousen)', meaning: 'Challenge', example: '新たな課題に挑戦する。' },
};

export const SmartStudyPulse: React.FC<SmartStudyPulseProps> = ({
  selectedLevel,
  cards,
  dueCount,
  overallReadiness,
  vocabReadiness,
  grammarReadiness,
  readingReadiness,
  onStartSRS,
  onStartExam,
  onOpenKanjiTrace,
  onOpenKanjiAnimation,
}) => {
  const [isSpeaking, setIsSpeaking] = useState(false);

  const spotlight = useMemo(() => {
    const levelCards = cards.filter((c) => c.level === selectedLevel);
    if (levelCards.length > 0) {
      const dayIndex = new Date().getDate() % levelCards.length;
      const pick = levelCards[dayIndex];
      return {
        kanji: pick.term,
        reading: `${pick.reading} (${pick.romaji})`,
        meaning: pick.meaning,
        example: pick.exampleJp,
        exampleEn: pick.exampleEn,
      };
    }
    const fb = LEVEL_KANJI_FALLBACK[selectedLevel];
    return { ...fb, exampleEn: '' };
  }, [cards, selectedLevel]);

  const recommendation = useMemo(() => {
    if (dueCount >= 5) {
      return {
        badge: 'High-Impact Retention',
        title: `Clear ${dueCount} due ${selectedLevel} SRS flashcards`,
        reason: 'Spaced repetition right before forgetting boosts long-term recall by up to 2.4x.',
        cta: 'Start SRS Session',
        action: onStartSRS,
      };
    }
    const weakest = [
      { name: 'Vocabulary', score: vocabReadiness, action: onStartSRS, cta: 'Drill Vocabulary' },
      { name: 'Grammar', score: grammarReadiness, action: onStartExam, cta: 'Take Grammar Mock' },
      { name: 'Reading', score: readingReadiness, action: onStartExam, cta: 'Practice Reading' },
    ].sort((a, b) => a.score - b.score)[0];

    return {
      badge: `Weakest Skill: ${weakest.name} (${weakest.score}%)`,
      title: `Boost your JLPT ${selectedLevel} ${weakest.name} score`,
      reason: `Your ${weakest.name.toLowerCase()} readiness is trailing your other sections. A focused 10-minute drill will lift your overall pass probability.`,
      cta: weakest.cta,
      action: weakest.action,
    };
  }, [dueCount, selectedLevel, vocabReadiness, grammarReadiness, readingReadiness, onStartSRS, onStartExam]);

  const handleSpeak = async () => {
    setIsSpeaking(true);
    try {
      await playJapaneseAudio(`${spotlight.kanji}。${spotlight.example}`, JLPT_LEVEL_SPEED[selectedLevel]);
    } finally {
      setIsSpeaking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left: Interactive Word / Kanji of the Day */}
      <div className="lg:col-span-6 bg-white rounded-3xl border border-stone-200/90 p-6 shadow-[0_8px_30px_rgba(28,25,23,0.04)] flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-indigo-900 bg-indigo-50 px-3 py-1 rounded-full border border-indigo-200/70">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            <span>JLPT {selectedLevel} Word Spotlight</span>
          </div>
          <button
            onClick={handleSpeak}
            disabled={isSpeaking}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Volume2 className={`w-4 h-4 text-indigo-700 ${isSpeaking ? 'animate-pulse' : ''}`} />
            <span>Listen</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 py-2">
          <div className="px-5 py-4 rounded-2xl bg-gradient-to-br from-indigo-950 to-stone-900 text-white text-center shrink-0 shadow-sm">
            <div className="text-3xl sm:text-4xl font-bold font-serif tracking-wide">
              {spotlight.kanji}
            </div>
          </div>
          <div className="space-y-1.5 min-w-0">
            <div className="text-sm font-semibold text-indigo-900">{spotlight.reading}</div>
            <div className="text-lg sm:text-xl font-bold text-stone-900">{spotlight.meaning}</div>
            <p className="text-sm text-stone-700 font-serif">{spotlight.example}</p>
            {spotlight.exampleEn && (
              <p className="text-xs text-stone-500">{spotlight.exampleEn}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-stone-100">
          {onOpenKanjiAnimation && (
            <button
              onClick={() => onOpenKanjiAnimation(spotlight.kanji[0])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-800 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-indigo-700" />
              <span>Stroke Animation</span>
            </button>
          )}
          {onOpenKanjiTrace && (
            <button
              onClick={() => onOpenKanjiTrace(spotlight.kanji[0])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-950 text-xs font-semibold border border-indigo-200/80 transition-colors cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5 text-indigo-700" />
              <span>Practice Writing</span>
            </button>
          )}
        </div>
      </div>

      {/* Right: AI Next-Best-Action Coach + Pass Probability */}
      <div className="lg:col-span-6 bg-gradient-to-br from-stone-900 via-stone-900 to-indigo-950 text-white rounded-3xl p-6 shadow-md flex flex-col justify-between gap-4">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300 bg-white/10 px-3 py-1 rounded-full">
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>AI Study Coach</span>
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-200 bg-white/10 px-3 py-1 rounded-full">
            <Target className="w-3.5 h-3.5 text-amber-300" />
            <span>Pass Readiness: <strong className="font-mono text-white">{overallReadiness}%</strong></span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-indigo-300 uppercase tracking-wide flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5" />
            <span>{recommendation.badge}</span>
          </div>
          <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            {recommendation.title}
          </h3>
          <p className="text-sm text-stone-300 leading-relaxed">
            {recommendation.reason}
          </p>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
          <div className="text-xs text-stone-300">
            Estimated boost: <span className="font-mono font-bold text-emerald-300">+4–7% readiness</span>
          </div>
          <button
            onClick={recommendation.action}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-stone-100 text-stone-900 text-sm font-bold transition-all cursor-pointer shadow-sm"
          >
            <span>{recommendation.cta}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
