import React, { useState, useEffect, useCallback, useRef } from 'react';
import { SRSCard, SRSGrade, JLPTLevel } from '../types';
import { calculateSM2, getDueCards } from '../utils/srsEngine';
import { playJapaneseAudio, stopJapaneseAudio, playPitchContour } from '../utils/audioSpeech';
import { sanitizeRubyHtml } from '../utils/sanitizeRuby';
import {
  Volume2,
  VolumeX,
  Play,
  RotateCcw,
  Sparkles,
  Headphones,
  CheckCircle2,
  Music,
  ArrowRight,
  ChevronRight,
  Radio,
} from 'lucide-react';

interface SRSFlashcardViewProps {
  cards: SRSCard[];
  selectedLevel: JLPTLevel;
  onUpdateCard: (updatedCard: SRSCard) => void;
  onRecordStudyActivity: () => void;
  onBackToDashboard: () => void;
}

export const SRSFlashcardView: React.FC<SRSFlashcardViewProps> = ({
  cards,
  selectedLevel,
  onUpdateCard,
  onRecordStudyActivity,
  onBackToDashboard,
}) => {
  const dueCards = getDueCards(cards, selectedLevel);

  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [showFurigana, setShowFurigana] = useState<boolean>(true);
  const [audioSpeed, setAudioSpeed] = useState<number>(0.9);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [autoPlayAudio, setAutoPlayAudio] = useState<boolean>(false);
  const [activeAudioTarget, setActiveAudioTarget] = useState<'term' | 'sentence' | null>(null);
  const [completedCount, setCompletedCount] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setCurrentIndex(0);
    setCompletedCount(0);
    setIsFlipped(false);
  }, [selectedLevel]);

  const safeIndex = dueCards.length > 0 ? Math.min(currentIndex, dueCards.length - 1) : 0;
  const currentCard = dueCards[safeIndex];

  // Play Native Japanese Speech or imported audio file
  const handlePronounce = useCallback(
    async (text: string, targetType: 'term' | 'sentence' = 'term') => {
      // If already playing, stop current audio first
      if (isPlayingAudio) {
        stopJapaneseAudio();
        if (audioRef.current) {
          audioRef.current.pause();
          audioRef.current = null;
        }
        setIsPlayingAudio(false);
        setActiveAudioTarget(null);
        return;
      }

      setIsPlayingAudio(true);
      setActiveAudioTarget(targetType);

      // Check if card has an explicit audioUrl file
      if (currentCard?.audioUrl && targetType === 'term') {
        try {
          const audio = new Audio(currentCard.audioUrl);
          audio.playbackRate = audioSpeed;
          audioRef.current = audio;

          audio.onended = () => {
            setIsPlayingAudio(false);
            setActiveAudioTarget(null);
          };
          audio.onerror = async () => {
            // Fallback to Web Speech API
            await playJapaneseAudio(text, audioSpeed);
            setIsPlayingAudio(false);
            setActiveAudioTarget(null);
          };

          await audio.play();
          return;
        } catch {
          // Fallback to Web Speech API
        }
      }

      // Default: Native Web Speech API with ja-JP voice
      try {
        await playJapaneseAudio(text, audioSpeed);
      } finally {
        setIsPlayingAudio(false);
        setActiveAudioTarget(null);
      }
    },
    [audioSpeed, currentCard?.audioUrl, isPlayingAudio]
  );

  // Auto-play audio when card changes if autoPlayAudio is enabled
  useEffect(() => {
    if (autoPlayAudio && currentCard && !isFlipped) {
      const timer = setTimeout(() => {
        handlePronounce(currentCard.reading || currentCard.term, 'term');
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [currentIndex, autoPlayAudio, isFlipped]);

  const handlePitchPlay = useCallback((pitch: string) => {
    playPitchContour(pitch);
  }, []);

  const handleGrade = useCallback(
    (grade: SRSGrade) => {
      if (!currentCard) return;

      const sm2Result = calculateSM2(currentCard, grade);
      const updatedCard: SRSCard = {
        ...currentCard,
        interval: sm2Result.interval,
        repetition: sm2Result.repetition,
        easeFactor: sm2Result.easeFactor,
        dueDate: sm2Result.dueDate,
        state: sm2Result.state,
        lastReviewed: new Date().toISOString(),
      };

      onUpdateCard(updatedCard);
      onRecordStudyActivity();
      setCompletedCount((prev) => prev + 1);

      // Grading sets dueDate in the future so the graded card leaves dueCards;
      // keeping index at 0 (or clamping) advances cleanly to the next due card without skipping.
      setIsFlipped(false);
      setCurrentIndex((prev) => Math.max(0, Math.min(prev, dueCards.length - 2)));
    },
    [currentCard, dueCards.length, onRecordStudyActivity, onUpdateCard]
  );

  // Keyboard navigation shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((prev) => !prev);
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'a' || e.key === 'A') {
        // 'R' or 'A' key: replay native pronunciation
        e.preventDefault();
        if (currentCard) {
          handlePronounce(currentCard.reading || currentCard.term, 'term');
        }
      } else if (isFlipped) {
        if (e.key === '1') handleGrade(1);
        if (e.key === '2') handleGrade(3);
        if (e.key === '3') handleGrade(4);
        if (e.key === '4') handleGrade(5);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentCard, handleGrade, handlePronounce, isFlipped]);

  if (!currentCard || dueCards.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-8 shadow-xs">
        <div className="w-16 h-16 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl font-bold font-serif">
          完
        </div>
        <h2 className="text-2xl font-bold text-stone-900 dark:text-white tracking-tight">
          Session Complete! お疲れ様でした！
        </h2>
        <p className="text-stone-600 dark:text-stone-300 mt-2 text-sm leading-relaxed">
          You have reviewed all {completedCount} scheduled vocabulary cards for JLPT {selectedLevel}.
          Your memory retention intervals have been recalculated according to the SuperMemo SM-2 algorithm.
        </p>
        <div className="mt-6 flex justify-center gap-4">
          <button
            onClick={onBackToDashboard}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-xl transition-colors cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-12 px-3 sm:px-4">
      {/* Session Progress Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-stone-600 dark:text-stone-400">
        <div className="flex items-center gap-2">
          <button
            onClick={onBackToDashboard}
            className="text-stone-700 dark:text-stone-200 hover:text-stone-900 font-semibold cursor-pointer"
          >
            ← Back
          </button>
          <span aria-hidden="true">·</span>
          <span>JLPT {selectedLevel} Spaced Repetition</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums font-semibold text-stone-900 dark:text-stone-100">
            Card {completedCount + 1} of {completedCount + dueCards.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Auto-Play Audio Toggle */}
          <button
            onClick={() => setAutoPlayAudio((prev) => !prev)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 border ${
              autoPlayAudio
                ? 'bg-indigo-50 border-indigo-200 text-indigo-900 dark:bg-indigo-950 dark:border-indigo-800 dark:text-indigo-200 font-semibold'
                : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 text-stone-500'
            }`}
            title="Automatically play native pronunciation when a card appears"
          >
            <Radio className={`w-3.5 h-3.5 ${autoPlayAudio ? 'text-indigo-600 animate-pulse' : ''}`} />
            <span>Auto-Audio: {autoPlayAudio ? 'ON' : 'OFF'}</span>
          </button>

          {/* Furigana toggle */}
          <button
            onClick={() => setShowFurigana((prev) => !prev)}
            className={`px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer border ${
              showFurigana
                ? 'bg-stone-100 border-stone-300 dark:bg-stone-800 dark:border-stone-600 text-stone-800 dark:text-stone-200 font-medium'
                : 'bg-white dark:bg-stone-900 border-stone-200 dark:border-stone-700 text-stone-500'
            }`}
          >
            {showFurigana ? 'Furigana: ON' : 'Furigana: OFF'}
          </button>

          {/* Audio Speed selector */}
          <div className="flex items-center bg-stone-100 dark:bg-stone-800 rounded-lg p-0.5 border border-stone-200 dark:border-stone-700">
            {[0.75, 0.9, 1.1].map((spd) => (
              <button
                key={spd}
                onClick={() => setAudioSpeed(spd)}
                className={`px-2 py-0.5 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                  audioSpeed === spd
                    ? 'bg-white dark:bg-stone-700 text-stone-900 dark:text-white font-bold shadow-xs'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
                title={`Playback speed: ${spd}x`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-stone-200 dark:bg-stone-700 rounded-full h-1.5 overflow-hidden">
        <div
          className="bg-indigo-900 dark:bg-indigo-500 h-1.5 rounded-full transition-all duration-300"
          style={{
            width: `${((completedCount + 1) / Math.max(1, completedCount + dueCards.length)) * 100}%`,
          }}
        ></div>
      </div>

      {/* Interactive Flashcard Container */}
      <div className="bg-white dark:bg-stone-800/95 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 sm:p-10 shadow-sm min-h-[380px] flex flex-col justify-between relative transition-all">
        {/* Card Level Badge & SRS Status */}
        <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
          <div className="flex items-center gap-2">
            <span className="font-bold text-red-600 dark:text-red-400">JLPT {currentCard.level}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{currentCard.category}</span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span>Reps: {currentCard.repetition}</span>
            <span aria-hidden="true">·</span>
            <span>Interval: {currentCard.interval}d</span>
          </div>
        </div>

        {/* Card Front Centerpiece */}
        <div className="my-6 text-center space-y-4">
          {/* Main Japanese Term */}
          <div className="text-4xl sm:text-6xl font-black text-stone-900 dark:text-white tracking-wide font-sans">
            {showFurigana && currentCard.reading !== currentCard.term ? (
              <ruby>
                {currentCard.term}
                <rt className="text-base sm:text-xl font-normal text-stone-500 dark:text-stone-400 mb-1">
                  {currentCard.reading}
                </rt>
              </ruby>
            ) : (
              currentCard.term
            )}
          </div>

          {/* Romaji & Pitch Accent Contour */}
          <div className="flex items-center justify-center gap-3 text-sm text-stone-600 dark:text-stone-300 font-mono">
            <span>{currentCard.romaji}</span>
            <span aria-hidden="true">·</span>
            <button
              onClick={() => handlePitchPlay(currentCard.pitchAccent)}
              className="text-indigo-900 dark:text-indigo-300 hover:text-indigo-700 font-sans cursor-pointer flex items-center gap-1 group bg-indigo-50/70 dark:bg-indigo-950/40 px-2.5 py-0.5 rounded-md border border-indigo-100 dark:border-indigo-900/60"
              title="Click to hear Web Audio pitch accent tone curve"
            >
              <Music className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
              <span>{currentCard.pitchAccent}</span>
            </button>
          </div>

          {/* Primary Native-Speaker Pronunciation Button */}
          <div className="pt-2 flex flex-col items-center gap-2">
            <div className="inline-flex items-center p-1 bg-stone-50 dark:bg-stone-900/60 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
              <button
                onClick={() => handlePronounce(currentCard.reading || currentCard.term, 'term')}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer shadow-xs ${
                  isPlayingAudio && activeAudioTarget === 'term'
                    ? 'bg-indigo-900 text-white animate-pulse'
                    : 'bg-white dark:bg-stone-800 text-indigo-950 dark:text-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/80 border border-indigo-200/80 dark:border-indigo-800'
                }`}
                title="Play native Japanese audio pronunciation (Web Speech API)"
              >
                <Volume2
                  className={`w-4 h-4 text-indigo-600 dark:text-indigo-400 ${
                    isPlayingAudio && activeAudioTarget === 'term' ? 'animate-bounce text-white' : ''
                  }`}
                />
                <span>
                  {isPlayingAudio && activeAudioTarget === 'term'
                    ? 'Playing Pronunciation...'
                    : 'Play Native Audio (発音を聞く)'}
                </span>

                {/* Sound wave visualizer pill */}
                {isPlayingAudio && activeAudioTarget === 'term' && (
                  <span className="flex items-center space-x-0.5 ml-1">
                    <span className="w-1 h-3 bg-white rounded-full animate-pulse"></span>
                    <span className="w-1 h-4 bg-white rounded-full animate-pulse delay-75"></span>
                    <span className="w-1 h-2 bg-white rounded-full animate-pulse delay-150"></span>
                  </span>
                )}
              </button>

              {/* Stop audio button if currently speaking */}
              {isPlayingAudio && (
                <button
                  onClick={() => {
                    stopJapaneseAudio();
                    setIsPlayingAudio(false);
                    setActiveAudioTarget(null);
                  }}
                  className="p-2.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors ml-1 cursor-pointer"
                  title="Stop audio playback"
                >
                  <VolumeX className="w-4 h-4 text-rose-500" />
                </button>
              )}
            </div>

            <span className="text-[11px] text-stone-400 font-mono">
              Shortcuts: Press <kbd className="px-1 py-0.5 bg-stone-100 dark:bg-stone-700 rounded text-stone-600 dark:text-stone-300 font-mono text-[10px]">R</kbd> or <kbd className="px-1 py-0.5 bg-stone-100 dark:bg-stone-700 rounded text-stone-600 dark:text-stone-300 font-mono text-[10px]">A</kbd> to replay audio anytime
            </span>
          </div>
        </div>

        {/* Back of Card Content (revealed on flip) */}
        {isFlipped ? (
          <div className="pt-6 border-t border-stone-200 dark:border-stone-700 space-y-4 animate-in fade-in duration-200">
            {/* Meaning & Part of Speech */}
            <div className="text-center">
              <div className="text-xs text-stone-500 dark:text-stone-400 font-medium">English Meaning</div>
              <div className="text-xl sm:text-2xl font-black text-stone-900 dark:text-white mt-1">
                {currentCard.meaning}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5 font-mono">
                {currentCard.partOfSpeech}
              </div>
            </div>

            {/* Authentic Example Sentence with dedicated audio button */}
            <div className="bg-stone-50 dark:bg-stone-900/60 rounded-2xl p-4 sm:p-5 border border-stone-200 dark:border-stone-800 space-y-2.5 text-left">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider text-[11px]">
                  Authentic Example Context
                </span>
                <button
                  onClick={() => handlePronounce(currentCard.exampleJp, 'sentence')}
                  className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    isPlayingAudio && activeAudioTarget === 'sentence'
                      ? 'bg-indigo-900 text-white animate-pulse'
                      : 'text-indigo-900 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/80 bg-indigo-50 dark:bg-indigo-950/50'
                  }`}
                  title="Listen to full natural example sentence pronunciation"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>
                    {isPlayingAudio && activeAudioTarget === 'sentence'
                      ? 'Speaking Sentence...'
                      : 'Listen Sentence'}
                  </span>
                </button>
              </div>

              <div
                className="text-base sm:text-lg text-stone-900 dark:text-white leading-relaxed font-sans"
                dangerouslySetInnerHTML={{
                  __html: sanitizeRubyHtml(
                    showFurigana ? currentCard.exampleFurigana : currentCard.exampleJp
                  ),
                }}
              />
              <div className="text-xs sm:text-sm text-stone-600 dark:text-stone-300">
                {currentCard.exampleEn}
              </div>
            </div>

            {/* Mnemonic / Memory Anchor */}
            {currentCard.mnemonic && (
              <div className="text-xs text-stone-500 text-left bg-amber-50/60 dark:bg-amber-950/30 p-3.5 rounded-xl border border-amber-200/70 dark:border-amber-900/50">
                <span className="font-bold text-amber-900 dark:text-amber-200">Mnemonic Key: </span>
                <span className="text-amber-800 dark:text-amber-300">{currentCard.mnemonic}</span>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center pt-6 border-t border-stone-200 dark:border-stone-700">
            <button
              onClick={() => setIsFlipped(true)}
              className="w-full py-3.5 text-sm font-bold text-stone-900 dark:text-white bg-stone-100 dark:bg-stone-700 hover:bg-stone-200 dark:hover:bg-stone-600 rounded-xl transition-colors cursor-pointer"
            >
              Show Answer & Definition (or press Space)
            </button>
          </div>
        )}
      </div>

      {/* SuperMemo SM-2 Rating Buttons (when flipped) */}
      {isFlipped && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
          <button
            onClick={() => handleGrade(1)}
            className="p-3.5 text-left bg-white dark:bg-stone-800 border border-red-200 dark:border-red-900/60 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors cursor-pointer group shadow-xs"
          >
            <div className="text-xs font-bold text-red-700 dark:text-red-400 flex justify-between">
              <span>Again (1)</span>
              <span className="font-mono text-red-500 text-[11px]">&lt;10 min</span>
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
              Forgotten / Incorrect
            </div>
          </button>

          <button
            onClick={() => handleGrade(3)}
            className="p-3.5 text-left bg-white dark:bg-stone-800 border border-amber-200 dark:border-amber-900/60 hover:bg-amber-50 dark:hover:bg-amber-950/30 rounded-xl transition-colors cursor-pointer group shadow-xs"
          >
            <div className="text-xs font-bold text-amber-700 dark:text-amber-400 flex justify-between">
              <span>Hard (2)</span>
              <span className="font-mono text-amber-600 text-[11px]">1 day</span>
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
              Recalled with effort
            </div>
          </button>

          <button
            onClick={() => handleGrade(4)}
            className="p-3.5 text-left bg-white dark:bg-stone-800 border border-indigo-200 dark:border-indigo-900/60 hover:bg-indigo-50 dark:hover:bg-indigo-950/30 rounded-xl transition-colors cursor-pointer group shadow-xs"
          >
            <div className="text-xs font-bold text-indigo-900 dark:text-indigo-300 flex justify-between">
              <span>Good (3)</span>
              <span className="font-mono text-indigo-600 dark:text-indigo-400 text-[11px]">
                {Math.max(1, Math.round(currentCard.interval * currentCard.easeFactor))}d
              </span>
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
              Normal hesitation
            </div>
          </button>

          <button
            onClick={() => handleGrade(5)}
            className="p-3.5 text-left bg-white dark:bg-stone-800 border border-emerald-200 dark:border-emerald-900/60 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 rounded-xl transition-colors cursor-pointer group shadow-xs"
          >
            <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 flex justify-between">
              <span>Easy (4)</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 text-[11px]">
                {Math.max(4, Math.round(currentCard.interval * currentCard.easeFactor * 1.3))}d
              </span>
            </div>
            <div className="text-[11px] text-stone-500 dark:text-stone-400 mt-1">
              Instant recall
            </div>
          </button>
        </div>
      )}

      {/* Keyboard Shortcuts Hint */}
      <div className="text-center text-xs text-stone-400">
        Shortcuts: <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 rounded text-stone-700 dark:text-stone-300 font-mono">Space</kbd> Flip · <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 rounded text-stone-700 dark:text-stone-300 font-mono">R</kbd> Pronounce · <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 rounded text-stone-700 dark:text-stone-300 font-mono">1</kbd> Again · <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 rounded text-stone-700 dark:text-stone-300 font-mono">2</kbd> Hard · <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 rounded text-stone-700 dark:text-stone-300 font-mono">3</kbd> Good · <kbd className="px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 rounded text-stone-700 dark:text-stone-300 font-mono">4</kbd> Easy
      </div>
    </div>
  );
};
