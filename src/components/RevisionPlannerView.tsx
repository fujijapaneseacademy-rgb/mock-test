import React, { useState } from 'react';
import { StudyPlanItem, JLPTLevel, SRSCard, MistakeNotebookEntry, StudentProfile } from '../types';
import {
  Calendar,
  CheckCircle2,
  Clock,
  Sparkles,
  TrendingUp,
  Brain,
  Layers,
  Award,
  ChevronRight,
  Flame,
  Target,
  BookOpen,
} from 'lucide-react';

interface RevisionPlannerViewProps {
  studyPlan: StudyPlanItem[];
  onUpdateStudyPlan: (plan: StudyPlanItem[]) => void;
  cards: SRSCard[];
  mistakes: MistakeNotebookEntry[];
  profile: StudentProfile;
  selectedLevel: JLPTLevel;
  onStartExam: () => void;
  onStartSRS: () => void;
}

export const RevisionPlannerView: React.FC<RevisionPlannerViewProps> = ({
  studyPlan,
  onUpdateStudyPlan,
  cards,
  mistakes,
  profile,
  selectedLevel,
  onStartExam,
  onStartSRS,
}) => {
  // Toggle day completion
  const handleToggleDay = (id: string) => {
    const updated = studyPlan.map((item) => (item.id === id ? { ...item, completed: !item.completed } : item));
    onUpdateStudyPlan(updated);
  };

  const completedDaysCount = studyPlan.filter((p) => p.completed).length;
  const planProgressPct = Math.round((completedDaysCount / studyPlan.length) * 100);

  // Spaced repetition stages count
  const stageStats = [
    { label: 'Stage 1 (1 Day)', count: cards.filter((c) => c.interval <= 1).length, color: 'bg-rose-500' },
    { label: 'Stage 2 (3 Days)', count: cards.filter((c) => c.interval > 1 && c.interval <= 3).length, color: 'bg-amber-500' },
    { label: 'Stage 3 (7 Days)', count: cards.filter((c) => c.interval > 3 && c.interval <= 7).length, color: 'bg-indigo-500' },
    { label: 'Stage 4 (14 Days)', count: cards.filter((c) => c.interval > 7 && c.interval <= 14).length, color: 'bg-blue-500' },
    { label: 'Stage 5 (30+ Days)', count: cards.filter((c) => c.interval > 14).length, color: 'bg-emerald-500' },
  ];

  // Calculated JLPT Readiness Score (0 to 100%)
  const totalCardsForLevel = cards.filter((c) => c.level === selectedLevel).length || 1;
  const masteredCards = cards.filter((c) => c.level === selectedLevel && c.state === 'mastered').length;
  const srsMasteryRate = (masteredCards / totalCardsForLevel) * 100;
  const streakBonus = Math.min(profile.currentStreak * 3, 25);
  const readinessScore = Math.min(Math.round(40 + srsMasteryRate * 0.4 + streakBonus), 98);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner */}
      <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 uppercase tracking-wider">
              <Calendar className="w-4 h-4" />
              <span>Smart Revision Planner</span>
              <span>·</span>
              <span className="text-stone-500">Spaced Retention & Readiness Index</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight mt-1">
              Structured Study Schedule & JLPT {selectedLevel} Readiness
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 max-w-2xl mt-1">
              Harmonize daily SRS reviews, timed mock trials, and targeted mistake revisions. Follow a balanced 7-day cyclical roadmap aligned with the official JLPT scoring distribution.
            </p>
          </div>

          {/* Fuji JLPT Readiness Index Box */}
          <div className="bg-stone-900 text-white p-5 rounded-2xl border border-stone-800 shadow-md flex items-center gap-4 shrink-0">
            <div className="relative w-14 h-14 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-stone-700"
                  strokeWidth="3.5"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="text-emerald-400 transition-all duration-1000"
                  strokeDasharray={`${readinessScore}, 100`}
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
              <span className="absolute font-bold text-sm font-mono text-emerald-400">
                {readinessScore}%
              </span>
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                Fuji Readiness Index
              </div>
              <div className="text-sm font-bold text-white">
                {readinessScore >= 75 ? 'Pass Benchmark Cleared' : 'Needs Reinforcement'}
              </div>
              <div className="text-[11px] text-stone-400 font-mono mt-0.5">
                {profile.currentStreak}d streak · {cards.length} cards in vault
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Grid: 7-Day Weekly Curriculum & Spaced Interval Stages */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Weekly Curriculum (2 Columns) */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-stone-900">7-Day Targeted JLPT Curriculum</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                Daily 30-45 minute modules structured around the official exam blueprint.
              </p>
            </div>
            <div className="text-xs font-mono font-bold text-stone-600 bg-stone-100 px-3 py-1.5 rounded-xl">
              {completedDaysCount}/7 Completed ({planProgressPct}%)
            </div>
          </div>

          {/* Progress bar */}
          <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden">
            <div
              className="bg-indigo-900 h-full transition-all duration-500 rounded-full"
              style={{ width: `${planProgressPct}%` }}
            />
          </div>

          <div className="space-y-2.5">
            {studyPlan.map((item) => (
              <div
                key={item.id}
                onClick={() => handleToggleDay(item.id)}
                className={`p-4 rounded-xl border text-xs transition-all cursor-pointer flex items-center justify-between ${
                  item.completed
                    ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                    : 'bg-stone-50 border-stone-200 hover:bg-stone-100 text-stone-800'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-5 h-5 rounded-md flex items-center justify-center border transition-colors ${
                      item.completed
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-stone-300 bg-white'
                    }`}
                  >
                    {item.completed && <CheckCircle2 className="w-3.5 h-3.5" />}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-stone-900 font-mono">{item.dayOfWeek}:</span>
                      <span className={`font-semibold ${item.completed ? 'line-through text-stone-400' : ''}`}>
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-stone-400 mt-0.5">
                      <span className="uppercase font-mono text-[10px] bg-white px-1.5 py-0.2 rounded border border-stone-200">
                        {item.category}
                      </span>
                      <span>{item.durationMinutes} minutes</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {item.category === 'mock-exam' ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartExam();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-indigo-900 text-white font-bold text-[11px] hover:bg-indigo-800 transition-colors"
                    >
                      Start Exam
                    </button>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartSRS();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-stone-200 text-stone-800 font-semibold text-[11px] hover:bg-stone-300 transition-colors"
                    >
                      Practice
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Spaced Repetition Retention Hierarchy (1 Column) */}
        <div className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-bold text-stone-900">Spaced Retention Stages</h2>
              <p className="text-xs text-stone-500 mt-0.5">
                SM-2 algorithm memory distribution for JLPT vocabulary & mistakes.
              </p>
            </div>

            <div className="space-y-3 pt-2">
              {stageStats.map((st, i) => (
                <div key={i} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-stone-700">{st.label}</span>
                    <span className="font-mono font-bold text-stone-900">{st.count} cards</span>
                  </div>
                  <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${st.color} transition-all`}
                      style={{
                        width: `${Math.min(100, Math.round((st.count / Math.max(cards.length, 1)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="bg-stone-50 p-4 rounded-xl border border-stone-200 text-xs space-y-1 text-stone-600">
              <strong className="text-stone-900 block">Optimal Review Timing:</strong>
              <p className="leading-relaxed">
                Items reviewed at the 1d, 3d, 7d, 14d, and 30d milestones transition from short-term memory to permanent cognitive recall under exam pressure.
              </p>
            </div>
          </div>

          <div className="pt-4 border-t border-stone-100 flex gap-2">
            <button
              onClick={onStartSRS}
              className="flex-1 py-2.5 text-xs font-bold text-white bg-indigo-900 hover:bg-indigo-800 rounded-xl transition-colors cursor-pointer text-center shadow-xs"
            >
              Open Daily SRS
            </button>
            <button
              onClick={onStartExam}
              className="flex-1 py-2.5 text-xs font-bold text-stone-800 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-xl transition-colors cursor-pointer text-center"
            >
              Take Mock Exam
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
