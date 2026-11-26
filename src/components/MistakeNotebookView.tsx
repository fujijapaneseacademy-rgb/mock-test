import React, { useState, useMemo } from 'react';
import { MistakeNotebookEntry, JLPTLevel, QuestionCategory } from '../types';
import {
  BookX,
  CheckCircle,
  RotateCcw,
  Volume2,
  Sparkles,
  ArrowRight,
  Filter,
  Flame,
  Award,
  ChevronRight,
  XCircle,
  HelpCircle,
} from 'lucide-react';

interface MistakeNotebookViewProps {
  mistakes: MistakeNotebookEntry[];
  onUpdateMistakes: (updated: MistakeNotebookEntry[]) => void;
  onOpenResearch?: (questionData: any) => void;
}

export const MistakeNotebookView: React.FC<MistakeNotebookViewProps> = ({
  mistakes,
  onUpdateMistakes,
  onOpenResearch,
}) => {
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeDrillIndex, setActiveDrillIndex] = useState<number | null>(null);
  const [drillSelectedOption, setDrillSelectedOption] = useState<number | null>(null);
  const [drillAnswerSubmitted, setDrillAnswerSubmitted] = useState<boolean>(false);

  // Audio speech synthesis helper
  const handlePlayAudio = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.95;
    window.speechSynthesis.speak(utterance);
  };

  // Filtered mistakes
  const filteredMistakes = useMemo(() => {
    return mistakes.filter((m) => {
      const matchLevel = selectedLevel === 'all' || m.level === selectedLevel;
      const matchCat = selectedCategory === 'all' || m.category === selectedCategory;
      return matchLevel && matchCat;
    });
  }, [mistakes, selectedLevel, selectedCategory]);

  // Mistakes due for spaced repetition review
  const dueMistakes = useMemo(() => {
    const now = new Date();
    return filteredMistakes.filter((m) => !m.mastered && new Date(m.nextReviewDate) <= now);
  }, [filteredMistakes]);

  // Overall statistics
  const stats = useMemo(() => {
    const total = mistakes.length;
    const mastered = mistakes.filter((m) => m.mastered).length;
    const dueCount = mistakes.filter((m) => !m.mastered && new Date(m.nextReviewDate) <= new Date()).length;
    return { total, mastered, dueCount };
  }, [mistakes]);

  // Start Practice Drill
  const handleStartDrill = () => {
    if (filteredMistakes.length === 0) return;
    setActiveDrillIndex(0);
    setDrillSelectedOption(null);
    setDrillAnswerSubmitted(false);
  };

  // Submit Drill Answer
  const handleSubmitDrillAnswer = () => {
    if (activeDrillIndex === null || drillSelectedOption === null) return;
    setDrillAnswerSubmitted(true);

    const currentItem = filteredMistakes[activeDrillIndex];
    const isCorrect = drillSelectedOption === currentItem.correctIndex;

    const intervals = [1, 3, 7, 14, 30]; // Days
    const nextStep = isCorrect ? Math.min(currentItem.intervalStep + 1, 4) : 0;
    const isNowMastered = isCorrect && currentItem.intervalStep >= 4;
    const daysToAdd = intervals[nextStep];
    const nextReview = new Date(Date.now() + daysToAdd * 24 * 60 * 60 * 1000).toISOString();

    const updated = mistakes.map((m) =>
      m.id === currentItem.id
        ? {
            ...m,
            timesReviewed: m.timesReviewed + 1,
            timesMissed: isCorrect ? m.timesMissed : m.timesMissed + 1,
            mastered: isNowMastered,
            intervalStep: nextStep,
            nextReviewDate: nextReview,
          }
        : m
    );

    onUpdateMistakes(updated);
  };

  const handleNextDrillQuestion = () => {
    if (activeDrillIndex === null) return;
    if (activeDrillIndex + 1 < filteredMistakes.length) {
      setActiveDrillIndex(activeDrillIndex + 1);
      setDrillSelectedOption(null);
      setDrillAnswerSubmitted(false);
    } else {
      setActiveDrillIndex(null);
      setDrillSelectedOption(null);
      setDrillAnswerSubmitted(false);
    }
  };

  // Remove mistake
  const handleRemoveMistake = (id: string) => {
    const updated = mistakes.filter((m) => m.id !== id);
    onUpdateMistakes(updated);
  };

  const activeDrillItem = activeDrillIndex !== null ? filteredMistakes[activeDrillIndex] : null;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 uppercase tracking-wider">
              <BookX className="w-4 h-4" />
              <span>Adaptive Recovery Engine</span>
              <span>·</span>
              <span className="text-stone-500">Official Spaced Repetition (SM-2)</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight mt-1">
              Mistake Notebook & Targeted Drill Vault
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 max-w-2xl mt-1">
              Every incorrect answer from your timed JLPT mock exams is automatically archived here. Drill missed patterns on a 1d, 3d, 7d, 14d, and 30d spaced interval until you achieve permanent mastery.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <div className="bg-rose-50 border border-rose-200 text-rose-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <BookX className="w-4 h-4 text-rose-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-rose-500">Logged Mistakes</div>
                <div className="text-sm font-bold font-mono">{stats.total} Items</div>
              </div>
            </div>
            <div className="bg-amber-50 border border-amber-200 text-amber-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-amber-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-amber-500">Due for Review</div>
                <div className="text-sm font-bold font-mono">{stats.dueCount} Due Today</div>
              </div>
            </div>
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-3 py-2 rounded-xl flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" />
              <div>
                <div className="text-[10px] uppercase font-bold text-emerald-500">Mastered</div>
                <div className="text-sm font-bold font-mono">{stats.mastered} Resolved</div>
              </div>
            </div>
          </div>
        </div>

        {/* Action Button & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-stone-100">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-stone-400 uppercase text-[10px]">Level:</span>
            {['all', 'N5', 'N4', 'N3', 'N2', 'N1'].map((lvl) => (
              <button
                key={lvl}
                onClick={() => setSelectedLevel(lvl)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  selectedLevel === lvl
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {lvl.toUpperCase()}
              </button>
            ))}

            <span className="font-bold text-stone-400 uppercase text-[10px] ml-2">Category:</span>
            {['all', 'kanji-reading', 'vocabulary-context', 'grammar-structure', 'reading-comprehension', 'listening-comprehension'].map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                  selectedCategory === cat
                    ? 'bg-rose-900 text-white shadow-xs'
                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                }`}
              >
                {cat.replace('-', ' ').toUpperCase()}
              </button>
            ))}
          </div>

          <button
            onClick={handleStartDrill}
            disabled={filteredMistakes.length === 0}
            className="px-4 py-2 bg-rose-900 hover:bg-rose-800 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Practice Mistake Drills ({filteredMistakes.length})</span>
          </button>
        </div>
      </div>

      {/* ACTIVE DRILL MODE OVERLAY/SECTION */}
      {activeDrillItem && (
        <div className="bg-white rounded-2xl border-2 border-rose-300 p-6 sm:p-8 shadow-md space-y-6 animate-in fade-in zoom-in-95">
          <div className="flex items-center justify-between border-b border-stone-100 pb-4">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-2.5 py-1 rounded-md bg-rose-100 text-rose-900">
                Drill Question {(activeDrillIndex || 0) + 1} of {filteredMistakes.length}
              </span>
              <span className="text-xs text-stone-500 font-mono">
                From: {activeDrillItem.examTitle} ({activeDrillItem.level})
              </span>
            </div>
            <button
              onClick={() => setActiveDrillIndex(null)}
              className="text-stone-400 hover:text-stone-600 text-xs font-semibold cursor-pointer"
            >
              Exit Drill
            </button>
          </div>

          <div className="text-base sm:text-lg font-bold text-stone-900 whitespace-pre-line">
            {activeDrillItem.prompt}
          </div>

          {activeDrillItem.readingPassage && (
            <div className="text-xs bg-amber-50/50 p-4 rounded-xl border border-amber-200 text-stone-800 leading-relaxed">
              <span className="font-bold text-amber-800 block mb-1">Reading Passage:</span>
              {activeDrillItem.readingPassage}
            </div>
          )}

          {activeDrillItem.listeningScript && (
            <div className="text-xs bg-indigo-50/50 p-4 rounded-xl border border-indigo-200 text-stone-800 leading-relaxed whitespace-pre-line">
              <span className="font-bold text-indigo-800 block mb-1">Spoken Dialogue:</span>
              {activeDrillItem.listeningScript}
            </div>
          )}

          {/* Options */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeDrillItem.options.map((opt, i) => {
              const isSelected = drillSelectedOption === i;
              const isCorrect = i === activeDrillItem.correctIndex;
              const wasInitialMistake = i === activeDrillItem.userSelectedOption;

              let style = 'bg-stone-50 border-stone-200 text-stone-800 hover:bg-stone-100';
              if (drillAnswerSubmitted) {
                if (isCorrect) style = 'bg-emerald-100 border-emerald-400 text-emerald-950 font-bold';
                else if (isSelected) style = 'bg-rose-100 border-rose-400 text-rose-950 line-through';
              } else if (isSelected) {
                style = 'bg-indigo-900 text-white font-bold border-indigo-900';
              }

              return (
                <button
                  key={i}
                  disabled={drillAnswerSubmitted}
                  onClick={() => setDrillSelectedOption(i)}
                  className={`p-3.5 rounded-xl border text-left text-xs transition-all cursor-pointer flex items-center justify-between ${style}`}
                >
                  <span>({i + 1}) {opt}</span>
                  {wasInitialMistake && !drillAnswerSubmitted && (
                    <span className="text-[10px] font-bold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">
                      Previous Miss
                    </span>
                  )}
                  {drillAnswerSubmitted && isCorrect && (
                    <CheckCircle className="w-4 h-4 text-emerald-700" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Feedback & Explanation after submission */}
          {drillAnswerSubmitted && (
            <div className="p-4 rounded-xl border bg-stone-50 border-stone-200 space-y-2 text-xs">
              <div className="flex items-center gap-2">
                {drillSelectedOption === activeDrillItem.correctIndex ? (
                  <span className="font-bold text-emerald-800 flex items-center gap-1">
                    <CheckCircle className="w-4 h-4" /> Correct! Spaced repetition interval advanced.
                  </span>
                ) : (
                  <span className="font-bold text-rose-800 flex items-center gap-1">
                    <XCircle className="w-4 h-4" /> Not quite. Keep practicing this rule.
                  </span>
                )}
              </div>
              <p className="text-stone-700 leading-relaxed">{activeDrillItem.explanation}</p>
            </div>
          )}

          {/* Action Row */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={() => handlePlayAudio(activeDrillItem.prompt)}
              className="text-xs text-indigo-700 hover:text-indigo-900 flex items-center gap-1.5 cursor-pointer font-semibold"
            >
              <Volume2 className="w-4 h-4" />
              <span>Audio Pronunciation</span>
            </button>

            {!drillAnswerSubmitted ? (
              <button
                onClick={handleSubmitDrillAnswer}
                disabled={drillSelectedOption === null}
                className="px-5 py-2.5 rounded-xl bg-rose-900 hover:bg-rose-800 disabled:opacity-50 text-white font-bold text-xs cursor-pointer shadow-xs transition-colors"
              >
                Check Answer
              </button>
            ) : (
              <button
                onClick={handleNextDrillQuestion}
                className="px-5 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <span>{(activeDrillIndex || 0) + 1 === filteredMistakes.length ? 'Finish Drill' : 'Next Question'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* MISTAKES LIST */}
      <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
        <div className="px-6 py-4 bg-stone-50 border-b border-stone-200 flex justify-between items-center text-xs font-bold text-stone-600 uppercase tracking-wider">
          <span>Archived Incorrect Items ({filteredMistakes.length})</span>
          <span>Spaced Repetition Stages: 1d → 3d → 7d → 14d → 30d</span>
        </div>

        {filteredMistakes.length === 0 ? (
          <div className="p-12 text-center text-stone-500 space-y-2">
            <CheckCircle className="w-8 h-8 mx-auto text-emerald-500" />
            <p className="text-sm font-semibold">Your Mistake Notebook is empty!</p>
            <p className="text-xs">Take timed mock exams to automatically capture questions you find challenging.</p>
          </div>
        ) : (
          <div className="divide-y divide-stone-100">
            {filteredMistakes.map((m) => {
              const stageLabels = ['1 Day', '3 Days', '7 Days', '14 Days', '30 Days Mastered'];
              return (
                <div key={m.id} className="p-5 hover:bg-stone-50/60 transition-colors space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold bg-indigo-50 text-indigo-900 px-2 py-0.5 rounded border border-indigo-200">
                        {m.level}
                      </span>
                      <span className="text-xs text-stone-600 font-medium px-2 py-0.5 rounded bg-stone-100">
                        {m.category}
                      </span>
                      <span className="text-xs text-stone-400">·</span>
                      <span className="text-xs text-stone-500">{m.examTitle}</span>
                      <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full">
                        Missed {m.timesMissed}x
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-stone-500 font-mono text-[11px]">
                        SRS Stage: <strong>{stageLabels[m.intervalStep]}</strong>
                      </span>
                      {m.mastered && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          Mastered
                        </span>
                      )}
                      <button
                        onClick={() => handleRemoveMistake(m.id)}
                        className="text-stone-400 hover:text-rose-600 p-1 cursor-pointer"
                        title="Remove from notebook"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-sm font-semibold text-stone-900 whitespace-pre-line">
                    {m.prompt}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    {m.options.map((opt, i) => (
                      <div
                        key={i}
                        className={`p-2 rounded-lg border text-xs ${
                          i === m.correctIndex
                            ? 'bg-emerald-50 border-emerald-300 font-bold text-emerald-950'
                            : i === m.userSelectedOption
                            ? 'bg-rose-50 border-rose-300 text-rose-950 line-through'
                            : 'bg-white border-stone-200 text-stone-700'
                        }`}
                      >
                        ({i + 1}) {opt} {i === m.correctIndex && '✓'} {i === m.userSelectedOption && '✗'}
                      </div>
                    ))}
                  </div>

                  <div className="text-xs bg-stone-50 p-2.5 rounded-lg border border-stone-200 text-stone-700">
                    <strong className="text-stone-900">Official Explanation: </strong>
                    {m.explanation}
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <button
                      onClick={() => handlePlayAudio(m.prompt)}
                      className="text-indigo-700 hover:text-indigo-900 flex items-center gap-1 font-semibold cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Audio Pronunciation</span>
                    </button>
                    <span className="text-stone-400 font-mono text-[11px]">
                      Next Review: {new Date(m.nextReviewDate).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
