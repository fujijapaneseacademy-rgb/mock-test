import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Bell, Calendar, CheckCircle2, Clock, Mail } from 'lucide-react';
import { JLPTLevel, StudentProfile, SRSCard, ExamResult } from '../types';
import { getSRSMetrics } from '../utils/srsEngine';
import { computeDashboardReadiness, computePast7DaysActivity } from '../utils/dashboardMetrics';
import { getTrialStatus } from '../utils/securityStorage';
import { saveUserPreferences } from '../utils/cloudSync';
import { DailyGoalCard } from './DailyGoalCard';
import { SmartStudyPulse } from './SmartStudyPulse';
import { PWAInstallButton } from './PWAInstallButton';
import { FujiLogo } from './FujiLogo';
import { WeeklyAnalyticsChart } from './WeeklyAnalyticsChart';

interface DashboardViewProps {
  profile: StudentProfile;
  cards: SRSCard[];
  results: ExamResult[];
  selectedLevel: JLPTLevel;
  onSelectLevel: (lvl: JLPTLevel) => void;
  onStartSRS: () => void;
  onStartExam: () => void;
  onViewDiagnostic: (result: ExamResult) => void;
  onOpenCashfree: () => void;
  onUpdateProfile: (updatedProfile: StudentProfile) => void;
  onOpenKanjiTrace?: (kanji?: string) => void;
  onOpenKanjiAnimation?: (kanji?: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  cards,
  results,
  selectedLevel,
  onSelectLevel,
  onStartSRS,
  onStartExam,
  onViewDiagnostic,
  onOpenCashfree,
  onUpdateProfile,
  onOpenKanjiTrace,
  onOpenKanjiAnimation,
}) => {
  const metrics = getSRSMetrics(cards, selectedLevel);
  const trial = getTrialStatus(profile);

  // Calculate JLPT Readiness sub-scores based on real SRS reviews and mock exams
  const readiness = computeDashboardReadiness(cards, results, selectedLevel);
  const {
    hasExamResults,
    vocabReadiness,
    grammarReadiness,
    readingReadiness,
    overallReadiness,
  } = readiness;

  // Past 7 days consistency indicators from real profile.studyHistory
  const { days: pastDays, hasStudyHistory } = computePast7DaysActivity(profile);

  // Study Reminder & Exam Date Preferences State
  const isGoogleSignedIn = profile.authProvider === 'google' && Boolean(profile.googleSub);
  const [examDateInput, setExamDateInput] = useState<string>(profile.examDate || '');
  const [reminderTimeInput, setReminderTimeInput] = useState<string>(profile.reminderTime || '09:00');
  const [reminderOptInInput, setReminderOptInInput] = useState<boolean>(Boolean(profile.reminderOptIn));
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsFeedback, setPrefsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setExamDateInput(profile.examDate || '');
    setReminderTimeInput(profile.reminderTime || '09:00');
    setReminderOptInInput(Boolean(profile.reminderOptIn));
  }, [profile.examDate, profile.reminderTime, profile.reminderOptIn]);

  const handleSaveReminderPreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isGoogleSignedIn) {
      setPrefsFeedback({
        type: 'error',
        text: 'Please sign in with Google One Tap (top right) to save email reminder preferences.',
      });
      return;
    }

    setSavingPrefs(true);
    setPrefsFeedback(null);
    const res = await saveUserPreferences({
      targetLevel: selectedLevel,
      examDate: examDateInput || null,
      reminderOptIn: reminderOptInInput,
      reminderTime: reminderTimeInput || '09:00',
    });
    setSavingPrefs(false);

    if (res.success && res.preferences) {
      onUpdateProfile({
        ...profile,
        targetLevel: (res.preferences.targetLevel as JLPTLevel) || selectedLevel,
        examDate: res.preferences.examDate || undefined,
        reminderOptIn: res.preferences.reminderOptIn,
        reminderTime: res.preferences.reminderTime,
      });
      setPrefsFeedback({
        type: 'success',
        text: res.preferences.reminderOptIn
          ? 'Saved! You will receive study & exam countdown reminders.'
          : 'Saved! Email reminders are turned off.',
      });
    } else {
      setPrefsFeedback({
        type: 'error',
        text: res.error || 'Failed to save preferences.',
      });
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 14-Day Free Trial Notice Banner */}
      {!trial.isPro && (
        <div className="bg-stone-900 text-stone-100 rounded-xl p-5 border border-stone-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-stone-400">
              <span>Trial Status</span>
              <span aria-hidden="true">·</span>
              <span className="text-amber-400 font-medium">14 Days All-Inclusive Access</span>
              <span aria-hidden="true">·</span>
              <span>Encrypted Student Data</span>
            </div>
            <h2 className="text-base sm:text-lg font-semibold text-white">
              {trial.isExpired
                ? 'Your 14-day free trial has concluded. Activate subscription to continue.'
                : `Day ${14 - trial.daysRemaining + 1} of 14 · Full JLPT Pro Access`}
            </h2>
            <p className="text-xs sm:text-sm text-stone-300">
              Unrestricted access to all N5–N1 mock exams, SuperMemo SRS audio cards, and real-time Gemini AI diagnostic feedback.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onOpenCashfree}
              className="px-4 py-2 text-xs font-semibold bg-white text-stone-900 rounded-lg hover:bg-stone-100 transition-colors cursor-pointer whitespace-nowrap"
            >
              {trial.isExpired ? 'Upgrade via Cashfree' : 'Lock in Pro Membership'}
            </button>
          </div>
        </div>
      )}

      {/* Hero Welcome & Quick Actions */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative overflow-hidden bg-white/90 backdrop-blur-md rounded-2xl p-6 sm:p-8 border border-stone-200/90 shadow-[0_8px_30px_rgb(0,0,0,0.03)] flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6"
      >
        <div className="absolute top-0 left-0 right-0 h-1 fuji-prism-bar opacity-85" />
        <div className="flex items-start gap-4 max-w-2xl">
          <FujiLogo className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 drop-shadow-xs mt-1" />
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 font-medium">
              <span>Student Dashboard</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-stone-700">Current Track: JLPT {selectedLevel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-indigo-900 font-semibold">{profile.totalXp} XP Earned</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-stone-900">
              おかえりなさい, {profile.name}
            </h1>
            <p className="text-base sm:text-lg text-stone-600 leading-relaxed">
              Your spaced repetition queue has <span className="font-semibold text-stone-900 font-mono tabular-nums">{metrics.due} vocabulary items</span> due for retention practice today. Maintain your <span className="font-semibold text-red-600 font-mono tabular-nums">{profile.currentStreak}-day study streak</span>.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 shrink-0 w-full lg:w-auto">
          <PWAInstallButton />
          <motion.button
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={onStartSRS}
            className="px-5 py-3 text-sm sm:text-base font-semibold text-white bg-indigo-900 hover:bg-indigo-800 rounded-xl transition-colors cursor-pointer shadow-sm text-center"
          >
            Start SRS Reviews ({metrics.due} due)
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02, y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={onStartExam}
            className="px-5 py-3 text-sm sm:text-base font-semibold text-stone-800 bg-stone-100 hover:bg-stone-200 border border-stone-300 rounded-xl transition-colors cursor-pointer text-center"
          >
            Take JLPT {selectedLevel} Mock Exam
          </motion.button>
        </div>
      </motion.div>

      {/* Innovative AI Study Coach & Word Spotlight */}
      <SmartStudyPulse
        selectedLevel={selectedLevel}
        cards={cards}
        dueCount={metrics.due}
        overallReadiness={overallReadiness}
        vocabReadiness={vocabReadiness}
        grammarReadiness={grammarReadiness ?? 0}
        readingReadiness={readingReadiness ?? 0}
        onStartSRS={onStartSRS}
        onStartExam={onStartExam}
        onOpenKanjiTrace={onOpenKanjiTrace}
        onOpenKanjiAnimation={onOpenKanjiAnimation}
      />

      {/* Daily Vocabulary & Study Time Goal Tracker with SVG Progress Ring */}
      <DailyGoalCard
        profile={profile}
        onUpdateProfile={onUpdateProfile}
        onStartSRS={onStartSRS}
      />

      {/* Study Reminder & Target JLPT Exam Date Card */}
      <div className="bg-white p-6 rounded-xl border border-stone-200 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-stone-900">
                Study Reminders & JLPT Exam Countdown
              </h3>
              <p className="text-xs text-stone-500">
                Get daily due-card nudges and 14 / 7 / 3 / 1-day exam countdown emails to {isGoogleSignedIn ? profile.email : 'your Google email'}.
              </p>
            </div>
          </div>
          {!isGoogleSignedIn && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <Mail className="w-3.5 h-3.5" />
              Sign in with Google One Tap to enable
            </span>
          )}
        </div>

        <form onSubmit={handleSaveReminderPreferences} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-stone-400" />
                Target JLPT Exam Date
              </span>
            </label>
            <input
              type="date"
              value={examDateInput}
              onChange={(e) => setExamDateInput(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-700 mb-1">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-stone-400" />
                Preferred Reminder Time
              </span>
            </label>
            <input
              type="time"
              value={reminderTimeInput}
              onChange={(e) => setReminderTimeInput(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-stone-200 bg-stone-50 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div className="flex items-center h-[34px]">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={reminderOptInInput}
                onChange={(e) => setReminderOptInInput(e.target.checked)}
                className="w-4 h-4 rounded border-stone-300 text-indigo-700 focus:ring-indigo-600"
              />
              <span className="text-xs font-semibold text-stone-800">
                Send me study reminders
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={savingPrefs || !isGoogleSignedIn}
              className="w-full md:w-auto px-4 py-2 rounded-lg text-xs font-semibold bg-indigo-900 text-white hover:bg-indigo-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {savingPrefs ? 'Saving...' : 'Save Reminder Settings'}
            </button>
          </div>
        </form>

        {prefsFeedback && (
          <div
            className={`mt-3 text-xs px-3 py-2 rounded-lg border flex items-center gap-2 ${
              prefsFeedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {prefsFeedback.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{prefsFeedback.text}</span>
          </div>
        )}
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Streak */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.05 }}
          whileHover={{ y: -3 }}
          className="bg-white/95 p-5 rounded-xl border border-stone-200 shadow-xs hover:shadow-md transition-shadow"
        >
          <div className="text-xs text-stone-500 font-medium">Daily Streak</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-stone-900 font-mono tabular-nums">
              {profile.currentStreak}
            </span>
            <span className="text-sm text-stone-600">days in a row</span>
          </div>
          <div className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
            <span>Longest streak</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-stone-700">{profile.longestStreak} days</span>
          </div>
        </motion.div>

        {/* Metric 2: Cards Due Today */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.1 }}
          whileHover={{ y: -3 }}
          className="bg-white/95 p-5 rounded-xl border border-stone-200 shadow-xs hover:shadow-md transition-shadow"
        >
          <div className="text-xs text-stone-500 font-medium">SRS Review Queue</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-indigo-950 font-mono tabular-nums">
              {metrics.due}
            </span>
            <span className="text-sm text-stone-600">cards due</span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
            <span>{metrics.learning} learning</span>
            <span aria-hidden="true">·</span>
            <span>{metrics.mastered} mastered</span>
          </div>
        </motion.div>

        {/* Metric 3: JLPT Readiness */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.15 }}
          whileHover={{ y: -3 }}
          className="bg-white/95 p-5 rounded-xl border border-stone-200 shadow-xs hover:shadow-md transition-shadow"
        >
          <div className="text-xs text-stone-500 font-medium">JLPT {selectedLevel} Readiness</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-emerald-700 font-mono tabular-nums">
              {hasExamResults || vocabReadiness > 0 ? `${overallReadiness}%` : '—'}
            </span>
            <span className="text-sm text-stone-600">
              {hasExamResults ? 'mastery' : 'no exam yet'}
            </span>
          </div>
          {hasExamResults || vocabReadiness > 0 ? (
            <div className="mt-3 w-full bg-stone-100 rounded-full h-1.5 overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${overallReadiness}%` }}
                transition={{ duration: 0.7, ease: 'easeOut' }}
                className="bg-emerald-600 h-1.5 rounded-full"
              />
            </div>
          ) : (
            <p className="mt-3 text-xs text-stone-500">
              Take a mock exam to see your readiness
            </p>
          )}
        </motion.div>

        {/* Metric 4: Free Trial Countdown */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.2 }}
          whileHover={{ y: -3 }}
          className="bg-white/95 p-5 rounded-xl border border-stone-200 shadow-xs hover:shadow-md transition-shadow"
        >
          <div className="text-xs text-stone-500 font-medium">Access Status</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-stone-900 font-mono tabular-nums">
              {trial.isPro ? 'Pro' : `${trial.daysRemaining}d`}
            </span>
            <span className="text-sm text-stone-600">
              {trial.isPro ? 'Lifetime' : 'trial remaining'}
            </span>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-stone-500">
            <span>Cashfree Gateway</span>
            <span aria-hidden="true">·</span>
            <button
              onClick={onOpenCashfree}
              className="text-indigo-900 font-medium hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>
        </motion.div>
      </div>

      {/* 7-Day Study Time & XP Gain Recharts Visualization */}
      <WeeklyAnalyticsChart profile={profile} results={results} />

      {/* Two-Column Core Layout: Weekly Habit Activity & JLPT Competency Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column (2 spans): Weekly Activity & SRS Memory Stages */}
        <div className="lg:col-span-2 space-y-6">
          {/* Weekly Consistency Heatmap */}
          <div className="bg-white p-6 rounded-xl border border-stone-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-stone-900">Weekly Study Habit Tracker</h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Consistent daily contact is scientifically proven to reinforce long-term Japanese synaptic retention.
                </p>
              </div>
              <span className="text-xs text-stone-500 font-mono tabular-nums">
                Goal: 20 cards/day
              </span>
            </div>

            {!hasStudyHistory ? (
              <div className="text-center py-6 border border-dashed border-stone-200 rounded-lg">
                <p className="text-xs font-medium text-stone-600">No study history yet</p>
                <p className="text-[11px] text-stone-500 mt-1">
                  Complete your first SRS flashcard session or mock exam to start tracking daily consistency.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-2 pt-2">
                {pastDays.map((d) => (
                  <div
                    key={d.date}
                    className={`p-3 rounded-lg border text-center transition-colors ${
                      d.completed
                        ? 'bg-indigo-50/60 border-indigo-200 text-indigo-950'
                        : 'bg-stone-50 border-stone-200 text-stone-400'
                    }`}
                  >
                    <div className="text-xs font-medium">{d.day}</div>
                    <div className="text-lg font-bold mt-1 font-mono tabular-nums">
                      {d.count}
                    </div>
                    <div className="text-[10px] text-stone-500 mt-0.5">cards</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* SuperMemo SM-2 Interval Breakdown */}
          <div className="bg-white p-6 rounded-xl border border-stone-200">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-stone-900">
                  SRS Memory Retention Funnel (JLPT {selectedLevel})
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Based on SuperMemo SM-2 interval expansion (Again 10m → 1d → 6d → 21d+).
                </p>
              </div>
              <span className="text-xs font-semibold text-stone-700 font-mono tabular-nums">
                {metrics.retentionRate}% estimated retention
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <div className="flex justify-between text-xs font-medium text-stone-700 mb-1">
                  <span>New & Learning (0–6 days interval)</span>
                  <span className="font-mono tabular-nums">{metrics.learning} cards</span>
                </div>
                <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-amber-500 h-2 rounded-full"
                    style={{ width: `${Math.min(100, (metrics.learning / Math.max(1, metrics.total)) * 100)}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-stone-700 mb-1">
                  <span>Review Phase (6–20 days interval)</span>
                  <span className="font-mono tabular-nums">{metrics.review} cards</span>
                </div>
                <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-indigo-600 h-2 rounded-full"
                    style={{ width: `${Math.min(100, (metrics.review / Math.max(1, metrics.total)) * 100)}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-stone-700 mb-1">
                  <span>Mastered (21+ days interval)</span>
                  <span className="font-mono tabular-nums">{metrics.mastered} cards</span>
                </div>
                <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-emerald-600 h-2 rounded-full"
                    style={{ width: `${Math.min(100, (metrics.mastered / Math.max(1, metrics.total)) * 100)}%` }}
                  ></div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column (1 span): JLPT Test Readiness & Recent AI Diagnostic Reports */}
        <div className="space-y-6">
          {/* JLPT Competency Radar */}
          <div className="bg-white p-6 rounded-xl border border-stone-200">
            <h3 className="text-base font-semibold text-stone-900 mb-1">
              JLPT {selectedLevel} Readiness Breakdown
            </h3>
            <p className="text-xs text-stone-500 mb-4">
              Passing threshold for official JLPT is typically 50% overall with minimum cutoffs in each section.
            </p>

            <div className="space-y-3.5">
              <div>
                <div className="flex justify-between text-xs font-medium mb-1">
                  <span className="text-stone-700">Vocabulary & Kanji (文字・語彙)</span>
                  <span className="font-mono tabular-nums text-stone-900">{vocabReadiness}%</span>
                </div>
                <div className="w-full bg-stone-100 rounded-full h-1.5">
                  <div className="bg-stone-800 h-1.5 rounded-full" style={{ width: `${vocabReadiness}%` }}></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium mb-1">
                  <span className="text-stone-700">Grammar & Syntax (文法)</span>
                  <span className="font-mono tabular-nums text-stone-900">
                    {grammarReadiness !== null ? `${grammarReadiness}%` : '—'}
                  </span>
                </div>
                <div className="w-full bg-stone-100 rounded-full h-1.5">
                  <div
                    className="bg-stone-800 h-1.5 rounded-full"
                    style={{ width: `${grammarReadiness ?? 0}%` }}
                  ></div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium mb-1">
                  <span className="text-stone-700">Reading Comprehension (読解)</span>
                  <span className="font-mono tabular-nums text-stone-900">
                    {readingReadiness !== null ? `${readingReadiness}%` : '—'}
                  </span>
                </div>
                <div className="w-full bg-stone-100 rounded-full h-1.5">
                  <div
                    className="bg-stone-800 h-1.5 rounded-full"
                    style={{ width: `${readingReadiness ?? 0}%` }}
                  ></div>
                </div>
              </div>

              {!hasExamResults && (
                <div className="p-2.5 rounded-lg bg-stone-50 border border-dashed border-stone-200 text-center">
                  <p className="text-xs text-stone-600">Take a mock exam to see your readiness</p>
                </div>
              )}

              <div className="pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-stone-500 text-[11px]">Kanji Mastery Tools</span>
                <div className="flex items-center gap-3">
                  {onOpenKanjiAnimation && (
                    <button
                      onClick={() => onOpenKanjiAnimation()}
                      className="text-xs font-semibold text-indigo-900 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>🎬 Stroke Animation →</span>
                    </button>
                  )}
                  {onOpenKanjiTrace && (
                    <button
                      onClick={() => onOpenKanjiTrace()}
                      className="text-xs font-semibold text-stone-700 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <span>✍️ Trace Dojo →</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Recent Mock Exams & AI Feedback Quick Access */}
          <div className="bg-white p-6 rounded-xl border border-stone-200">
            <h3 className="text-base font-semibold text-stone-900 mb-1">Recent AI Test Reports</h3>
            <p className="text-xs text-stone-500 mb-4">
              View granular performance diagnostics and open-ended writing corrections.
            </p>

            {results.length === 0 ? (
              <div className="text-center py-6 border border-dashed border-stone-200 rounded-lg">
                <p className="text-xs text-stone-500">No mock exams taken yet.</p>
                <button
                  onClick={onStartExam}
                  className="mt-2 text-xs font-semibold text-indigo-900 hover:underline cursor-pointer"
                >
                  Take your first JLPT mock exam →
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {results.slice(0, 3).map((res) => {
                  const isNat = res.track === 'nat_test';
                  const isPassed = res.passedFinal ?? res.passedOverall ?? false;
                  return (
                    <div
                      key={res.id}
                      onClick={() => onViewDiagnostic(res)}
                      className="p-3 rounded-lg border border-stone-200 hover:border-stone-300 hover:bg-stone-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-900">
                          {isNat ? 'NAT-TEST' : 'JLPT'} {res.level} Mock Exam
                        </span>
                        <span
                          className={`font-semibold font-mono tabular-nums ${
                            isPassed ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {res.percentage}% ({isPassed ? '合格 Passed' : '不合格 Needs Review'})
                        </span>
                      </div>
                      <div className="text-[11px] text-stone-500 mt-1 line-clamp-1">
                        {res.aiDiagnostic?.overallSummary || 'Diagnostic evaluation ready'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
