import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Timer,
  Flame,
  Sparkles,
  Play,
  Pause,
  RotateCcw,
  Plus,
  ArrowRight,
  SlidersHorizontal,
  CheckCircle2,
  X,
} from 'lucide-react';
import { StudentProfile } from '../types';
import { FujiLogo } from './FujiLogo';

interface DailyGoalCardProps {
  profile: StudentProfile;
  onUpdateProfile: (updated: StudentProfile) => void;
  onStartSRS: () => void;
}

export const DailyGoalCard: React.FC<DailyGoalCardProps> = ({
  profile,
  onUpdateProfile,
  onStartSRS,
}) => {
  const [goalType, setGoalType] = useState<'cards' | 'time'>(profile.dailyGoalType || 'cards');
  const [isEditingCustom, setIsEditingCustom] = useState<boolean>(false);
  const [customValue, setCustomValue] = useState<string>('');

  // Interactive Focus Timer state (15 mins default)
  const FOCUS_DURATION = 15 * 60;
  const [isFocusTimerActive, setIsFocusTimerActive] = useState<boolean>(false);
  const [focusSecondsLeft, setFocusSecondsLeft] = useState<number>(FOCUS_DURATION);
  const [showCelebrationNotice, setShowCelebrationNotice] = useState<boolean>(false);

  const currentCards = profile.cardsReviewedToday || 0;
  const targetCards = profile.dailyCardsTarget || 20;

  const currentMinutes = profile.minutesStudiedToday || 0;
  const targetMinutes = profile.dailyMinutesTarget || 30;

  const isCardsMode = goalType === 'cards';
  const currentVal = isCardsMode ? currentCards : currentMinutes;
  const targetVal = isCardsMode ? targetCards : targetMinutes;

  const percentage = Math.min(100, Math.round((currentVal / Math.max(1, targetVal)) * 100));
  const isGoalReached = currentVal >= targetVal;

  const cardsPct = Math.min(100, Math.round((currentCards / Math.max(1, targetCards)) * 100));
  const minsPct = Math.min(100, Math.round((currentMinutes / Math.max(1, targetMinutes)) * 100));

  // SVG Progress Ring calculations
  const radius = 68;
  const stroke = 10;
  const normalizedRadius = radius - stroke * 0.5;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  const focusElapsedPct = Math.round(((FOCUS_DURATION - focusSecondsLeft) / FOCUS_DURATION) * 100);

  // Trigger celebration notice when reaching 100%
  useEffect(() => {
    if (isGoalReached && percentage >= 100) {
      setShowCelebrationNotice(true);
    }
  }, [isGoalReached, percentage]);

  // Focus Timer countdown effect
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isFocusTimerActive && focusSecondsLeft > 0) {
      interval = setInterval(() => {
        setFocusSecondsLeft((prev) => {
          if (prev <= 1) {
            setIsFocusTimerActive(false);
            handleLogMinutes(15);
            return FOCUS_DURATION;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isFocusTimerActive, focusSecondsLeft]);

  // Handle Goal Type switch
  const handleSwitchType = (type: 'cards' | 'time') => {
    setGoalType(type);
    onUpdateProfile({
      ...profile,
      dailyGoalType: type,
    });
  };

  // Handle Preset selection
  const handleSelectPreset = (value: number) => {
    if (isCardsMode) {
      onUpdateProfile({
        ...profile,
        dailyCardsTarget: value,
        todayReviewsTarget: value,
      });
    } else {
      onUpdateProfile({
        ...profile,
        dailyMinutesTarget: value,
      });
    }
    setIsEditingCustom(false);
  };

  // Handle Custom value submit
  const handleSaveCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseInt(customValue, 10);
    if (!isNaN(val) && val > 0) {
      handleSelectPreset(val);
      setCustomValue('');
    }
  };

  // Quick log activity
  const updateTodayHistory = (deltaCards: number, deltaMinutes: number, deltaXp: number) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const existingHistory = profile.studyHistory || [];
    const todayIndex = existingHistory.findIndex((h) => h.date === todayStr);
    if (todayIndex >= 0) {
      return existingHistory.map((h, idx) =>
        idx === todayIndex
          ? {
              ...h,
              reviewsCount: h.reviewsCount + deltaCards,
              xpGained: h.xpGained + deltaXp,
              minutesStudied: (h.minutesStudied ?? profile.minutesStudiedToday ?? 0) + deltaMinutes,
            }
          : h
      );
    }
    return [
      {
        date: todayStr,
        reviewsCount: profile.cardsReviewedToday + deltaCards,
        mockExamsCompleted: 0,
        xpGained: deltaXp,
        minutesStudied: (profile.minutesStudiedToday || 0) + deltaMinutes,
      },
      ...existingHistory.slice(0, 14),
    ];
  };

  const handleLogCards = (count: number) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const xpGain = count * 5;
    onUpdateProfile({
      ...profile,
      cardsReviewedToday: profile.cardsReviewedToday + count,
      totalXp: profile.totalXp + xpGain,
      lastStudyDate: todayStr,
      studyHistory: updateTodayHistory(count, 0, xpGain),
    });
  };

  const handleLogMinutes = (minutes: number) => {
    const todayStr = new Date().toISOString().split('T')[0];
    const xpGain = minutes * 3;
    onUpdateProfile({
      ...profile,
      minutesStudiedToday: (profile.minutesStudiedToday || 0) + minutes,
      totalXp: profile.totalXp + xpGain,
      lastStudyDate: todayStr,
      studyHistory: updateTodayHistory(0, minutes, xpGain),
    });
  };

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <section className="bg-white rounded-3xl border border-stone-200/90 shadow-[0_8px_30px_rgba(28,25,23,0.04)] overflow-hidden">
      {/* Subtle Top Accent Strip */}
      <div className="h-1 w-full bg-gradient-to-r from-indigo-900 via-indigo-600 to-rose-500" />

      <div className="p-5 sm:p-6 space-y-5">
        {/* Header: Title, Streak Badge & Segmented Mode Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 pb-4 border-b border-stone-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-stone-50 border border-stone-200/80 flex items-center justify-center shrink-0 shadow-2xs">
              <FujiLogo className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-stone-500 font-medium">
                <span className="uppercase tracking-wider font-semibold text-stone-500">
                  Daily Goal Tracker
                </span>
                <span aria-hidden="true" className="text-stone-300">•</span>
                <span className="font-serif text-stone-600">今日の目標</span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200/70 font-semibold">
                  <Flame className="w-3 h-3 text-amber-600" />
                  {profile.currentStreak}d Streak
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-stone-900 tracking-tight mt-0.5">
                {isCardsMode ? 'Vocabulary Retention Target' : 'Daily Immersion Time'}
              </h2>
            </div>
          </div>

          {/* Segmented Metric Switcher */}
          <div
            role="tablist"
            aria-label="Daily goal metric"
            className="inline-flex items-center bg-stone-100/90 p-1 rounded-xl border border-stone-200/80 text-xs self-start sm:self-auto"
          >
            <button
              role="tab"
              aria-selected={isCardsMode}
              onClick={() => handleSwitchType('cards')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                isCardsMode
                  ? 'bg-white text-indigo-950 shadow-xs ring-1 ring-stone-200/60'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Cards Goal</span>
            </button>
            <button
              role="tab"
              aria-selected={!isCardsMode}
              onClick={() => handleSwitchType('time')}
              className={`px-3.5 py-1.5 rounded-lg font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                !isCardsMode
                  ? 'bg-white text-indigo-950 shadow-xs ring-1 ring-stone-200/60'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              <Timer className="w-3.5 h-3.5" />
              <span>Time Goal</span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Column: Radial Ring + Dual Progress Summary */}
          <div className="lg:col-span-5 flex flex-col justify-between p-5 rounded-2xl bg-gradient-to-b from-stone-50/90 to-indigo-50/30 border border-stone-200/70">
            <div className="flex flex-col items-center justify-center">
              <div className="relative w-44 h-44 flex items-center justify-center">
                <svg
                  height={168}
                  width={168}
                  viewBox="0 0 168 168"
                  className="rotate-[-90deg] w-full h-full max-w-[168px] max-h-[168px] drop-shadow-xs"
                >
                  <defs>
                    <linearGradient id="fujiGoalProgressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={isGoalReached ? '#059669' : '#312e81'} />
                      <stop offset="100%" stopColor={isGoalReached ? '#10b981' : '#4f46e5'} />
                    </linearGradient>
                  </defs>
                  {/* Track */}
                  <circle
                    stroke="#e7e5e4"
                    fill="transparent"
                    strokeWidth={stroke}
                    r={normalizedRadius}
                    cx={84}
                    cy={84}
                  />
                  {/* Progress */}
                  <circle
                    stroke="url(#fujiGoalProgressGrad)"
                    fill="transparent"
                    strokeWidth={stroke}
                    strokeDasharray={`${circumference} ${circumference}`}
                    style={{ strokeDashoffset }}
                    strokeLinecap="round"
                    className="transition-all duration-700 ease-out"
                    r={normalizedRadius}
                    cx={84}
                    cy={84}
                  />
                </svg>

                {/* Center Metrics */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3 pointer-events-none select-none">
                  <span className="text-3xl font-extrabold text-stone-900 font-mono tracking-tight tabular-nums leading-none">
                    {percentage}%
                  </span>
                  <span className="text-xs font-semibold text-stone-600 font-mono tabular-nums mt-1.5">
                    {currentVal} / {targetVal} {isCardsMode ? 'cards' : 'mins'}
                  </span>
                  <span
                    className={`mt-2 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                      isGoalReached
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                        : 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
                    }`}
                  >
                    {isGoalReached ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Completed</span>
                      </>
                    ) : (
                      <span>In Progress</span>
                    )}
                  </span>
                </div>
              </div>

              <p className="mt-3 text-center text-xs text-stone-600">
                {isGoalReached ? (
                  <span className="text-emerald-700 font-semibold inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Daily goal unlocked! お疲れ様でした！</span>
                  </span>
                ) : (
                  <span>
                    <strong className="text-stone-900 font-mono tabular-nums">
                      {Math.max(0, targetVal - currentVal)}
                    </strong>{' '}
                    {isCardsMode ? 'more cards to reach today’s goal' : 'more minutes to reach today’s goal'}
                  </span>
                )}
              </p>
            </div>

            {/* Dual Mini-Bars: Always see both Cards & Time */}
            <div className="mt-4 pt-3.5 border-t border-stone-200/70 grid grid-cols-2 gap-3 text-[11px]">
              <div className="bg-white/80 rounded-xl p-2.5 border border-stone-200/60">
                <div className="flex items-center justify-between font-semibold text-stone-700">
                  <span>Cards</span>
                  <span className="font-mono tabular-nums text-stone-900">
                    {currentCards}/{targetCards}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-500"
                    style={{ width: `${cardsPct}%` }}
                  />
                </div>
              </div>
              <div className="bg-white/80 rounded-xl p-2.5 border border-stone-200/60">
                <div className="flex items-center justify-between font-semibold text-stone-700">
                  <span>Immersion</span>
                  <span className="font-mono tabular-nums text-stone-900">
                    {currentMinutes}/{targetMinutes}m
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-stone-200 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 transition-all duration-500"
                    style={{ width: `${minsPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Target Presets, Quick Actions & Focus Pod */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-4">
            {/* Target Selector */}
            <div className="p-4 rounded-2xl bg-stone-50/60 border border-stone-200/70 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-800">Choose Daily Target</span>
                <button
                  onClick={() => setIsEditingCustom((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-indigo-800 hover:text-indigo-950 font-semibold cursor-pointer"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>{isEditingCustom ? 'Cancel' : 'Custom Target'}</span>
                </button>
              </div>

              {!isEditingCustom ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(isCardsMode ? [10, 20, 30, 50] : [15, 30, 45, 60]).map((preset) => {
                    const isCurrent = targetVal === preset;
                    return (
                      <button
                        key={preset}
                        onClick={() => handleSelectPreset(preset)}
                        className={`py-2.5 px-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer text-center ${
                          isCurrent
                            ? 'bg-indigo-950 text-white border-indigo-950 shadow-sm'
                            : 'bg-white text-stone-700 border-stone-200 hover:border-stone-300 hover:bg-stone-50'
                        }`}
                      >
                        <span className="font-mono">{preset}</span>{' '}
                        <span className="font-normal opacity-85">{isCardsMode ? 'cards' : 'mins'}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <form onSubmit={handleSaveCustom} className="flex gap-2">
                  <input
                    type="number"
                    min="1"
                    max="500"
                    value={customValue}
                    onChange={(e) => setCustomValue(e.target.value)}
                    placeholder={`Enter ${isCardsMode ? 'cards count' : 'minutes'}`}
                    className="flex-1 px-3 py-2 text-xs bg-white rounded-xl border border-stone-300 focus:outline-none focus:border-indigo-700 font-mono"
                    autoFocus
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-indigo-950 hover:bg-indigo-900 rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    Save Goal
                  </button>
                </form>
              )}
            </div>

            {/* Quick Log & Primary Practice CTA */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-stone-700 block">
                Quick Log & Practice
              </span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  onClick={() => handleLogCards(5)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50/80 hover:bg-indigo-100 text-indigo-950 font-semibold rounded-xl border border-indigo-200/80 transition-colors cursor-pointer"
                  title="Log 5 reviewed cards"
                >
                  <Plus className="w-3.5 h-3.5 text-indigo-700" />
                  <span>5 Cards Done</span>
                </button>
                <button
                  onClick={() => handleLogMinutes(10)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50/80 hover:bg-emerald-100 text-emerald-950 font-semibold rounded-xl border border-emerald-200/80 transition-colors cursor-pointer"
                  title="Log 10 study minutes"
                >
                  <Plus className="w-3.5 h-3.5 text-emerald-700" />
                  <span>10 Mins Studied</span>
                </button>
                <button
                  onClick={onStartSRS}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-stone-900 hover:bg-stone-800 text-white font-semibold rounded-xl transition-all cursor-pointer sm:ml-auto shadow-xs"
                >
                  <span>Open Flashcards</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Integrated 15-Minute Focus Immersion Pod */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-stone-900 via-stone-900 to-indigo-950 text-white shadow-sm space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                      isFocusTimerActive
                        ? 'bg-emerald-400 animate-pulse shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                        : 'bg-stone-500'
                    }`}
                  />
                  <div>
                    <div className="text-[11px] text-stone-300 font-medium">
                      15-Min Immersion Focus Session
                    </div>
                    <div className="text-lg font-mono font-bold tracking-tight tabular-nums leading-tight">
                      {formatTimer(focusSecondsLeft)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsFocusTimerActive((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isFocusTimerActive
                        ? 'bg-amber-400 text-stone-950 hover:bg-amber-300'
                        : 'bg-white text-stone-900 hover:bg-stone-100'
                    }`}
                  >
                    {isFocusTimerActive ? (
                      <>
                        <Pause className="w-3.5 h-3.5" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" />
                        <span>Start Focus</span>
                      </>
                    )}
                  </button>
                  {focusSecondsLeft < FOCUS_DURATION && (
                    <button
                      onClick={() => {
                        setIsFocusTimerActive(false);
                        setFocusSecondsLeft(FOCUS_DURATION);
                      }}
                      className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-stone-200 cursor-pointer transition-colors"
                      title="Reset timer"
                      aria-label="Reset timer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Subtle Focus Progress Bar */}
              <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-emerald-400 transition-all duration-500"
                  style={{ width: `${focusElapsedPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* 100% Milestone Celebration Toast */}
        {showCelebrationNotice && isGoalReached && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-950 rounded-2xl p-3.5 flex items-center justify-between text-xs animate-in fade-in duration-300">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                <strong>すばらしい！ Goal Milestone Complete!</strong> You reached today’s target of{' '}
                <span className="font-mono font-bold">
                  {targetVal} {isCardsMode ? 'cards' : 'minutes'}
                </span>
                . Keep up your streak!
              </span>
            </div>
            <button
              onClick={() => setShowCelebrationNotice(false)}
              className="text-emerald-700 hover:text-emerald-950 p-1 rounded-lg hover:bg-emerald-100 cursor-pointer ml-3"
              aria-label="Dismiss milestone notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </section>
  );
};
