import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { StudentProfile, ExamResult } from '../types';
import { Clock, Sparkles, TrendingUp, BarChart3 } from 'lucide-react';

interface WeeklyAnalyticsChartProps {
  profile: StudentProfile;
  results: ExamResult[];
}

interface DayChartDatum {
  date: string;
  dayLabel: string;
  shortDate: string;
  studyMinutes: number;
  xpGained: number;
  reviewsCount: number;
  mockExamsCompleted: number;
  isToday: boolean;
}

type ChartViewMode = 'combined' | 'time' | 'xp';

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    dataKey?: string;
    payload?: DayChartDatum;
  }>;
}

const ChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }

  const data = payload[0].payload;

  return (
    <div className="bg-white/95 backdrop-blur-xs border border-stone-200 rounded-xl shadow-lg p-3 text-xs min-w-[180px]">
      <div className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-stone-100">
        <span className="font-bold text-stone-900">
          {data.dayLabel} · {data.shortDate}
        </span>
        {data.isToday && (
          <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-indigo-50 text-indigo-900 border border-indigo-200 rounded">
            Today
          </span>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-stone-600">
            <span className="w-2 h-2 rounded-xs bg-indigo-900 inline-block" />
            Study Time
          </span>
          <span className="font-mono font-bold text-stone-900 tabular-nums">
            {data.studyMinutes} mins
          </span>
        </div>

        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-stone-600">
            <span className="w-2 h-2 rounded-full bg-emerald-600 inline-block" />
            XP Earned
          </span>
          <span className="font-mono font-bold text-emerald-700 tabular-nums">
            +{data.xpGained} XP
          </span>
        </div>

        <div className="pt-1.5 mt-1.5 border-t border-stone-100 flex items-center justify-between text-[11px] text-stone-500">
          <span>SRS Cards: {data.reviewsCount}</span>
          <span>Mocks: {data.mockExamsCompleted}</span>
        </div>
      </div>
    </div>
  );
};

export const WeeklyAnalyticsChart: React.FC<WeeklyAnalyticsChartProps> = ({
  profile,
  results,
}) => {
  const [viewMode, setViewMode] = useState<ChartViewMode>('combined');

  const chartData = useMemo<DayChartDatum[]>(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];
    const historyByDate = new Map<
      string,
      { reviewsCount: number; mockExamsCompleted: number; xpGained: number; minutesStudied: number }
    >();

    for (const entry of profile.studyHistory || []) {
      const existing = historyByDate.get(entry.date);
      const inferredMinutes =
        entry.minutesStudied !== undefined
          ? entry.minutesStudied
          : Math.round(entry.reviewsCount * 1.1 + entry.mockExamsCompleted * 20);

      if (existing) {
        historyByDate.set(entry.date, {
          reviewsCount: existing.reviewsCount + entry.reviewsCount,
          mockExamsCompleted: existing.mockExamsCompleted + entry.mockExamsCompleted,
          xpGained: existing.xpGained + entry.xpGained,
          minutesStudied: existing.minutesStudied + inferredMinutes,
        });
      } else {
        historyByDate.set(entry.date, {
          reviewsCount: entry.reviewsCount,
          mockExamsCompleted: entry.mockExamsCompleted,
          xpGained: entry.xpGained,
          minutesStudied: inferredMinutes,
        });
      }
    }

    // Fold in actual exam durations from results if not already accounted for
    const resultsByDate = new Map<string, { count: number; minutes: number }>();
    for (const res of results) {
      const dateStr = (res.timestamp || '').split('T')[0];
      if (!dateStr) continue;
      const mins = Math.max(1, Math.round((res.timeSpentSeconds || 0) / 60));
      const prev = resultsByDate.get(dateStr) || { count: 0, minutes: 0 };
      resultsByDate.set(dateStr, { count: prev.count + 1, minutes: prev.minutes + mins });
    }

    const days: DayChartDatum[] = [];
    const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(now);
      d.setDate(now.getDate() - offset);
      const dateStr = d.toISOString().split('T')[0];
      const isToday = dateStr === todayStr;

      const hist = historyByDate.get(dateStr);
      const resDay = resultsByDate.get(dateStr);

      let studyMinutes = hist ? hist.minutesStudied : resDay ? resDay.minutes : 0;
      let xpGained = hist ? hist.xpGained : 0;
      let reviewsCount = hist ? hist.reviewsCount : 0;
      const mockExamsCompleted = Math.max(hist?.mockExamsCompleted || 0, resDay?.count || 0);

      if (isToday) {
        studyMinutes = Math.max(studyMinutes, profile.minutesStudiedToday || 0);
        reviewsCount = Math.max(reviewsCount, profile.cardsReviewedToday || 0);
        if (xpGained === 0 && (profile.cardsReviewedToday > 0 || (profile.minutesStudiedToday || 0) > 0)) {
          xpGained = profile.cardsReviewedToday * 10 + (profile.minutesStudiedToday || 0) * 2;
        }
      }

      days.push({
        date: dateStr,
        dayLabel: weekdayNames[d.getDay()],
        shortDate: `${monthNames[d.getMonth()]} ${d.getDate()}`,
        studyMinutes,
        xpGained,
        reviewsCount,
        mockExamsCompleted,
        isToday,
      });
    }

    return days;
  }, [profile.studyHistory, profile.minutesStudiedToday, profile.cardsReviewedToday, results]);

  const summary = useMemo(() => {
    const totalMinutes = chartData.reduce((sum, d) => sum + d.studyMinutes, 0);
    const totalXp = chartData.reduce((sum, d) => sum + d.xpGained, 0);
    const avgMinutes = Math.round(totalMinutes / Math.max(1, chartData.length));
    const bestDay = chartData.reduce(
      (best, cur) => (cur.xpGained > best.xpGained ? cur : best),
      chartData[0]
    );
    return { totalMinutes, totalXp, avgMinutes, bestDay };
  }, [chartData]);

  const dailyMinutesTarget = profile.dailyMinutesTarget || 30;

  return (
    <section
      aria-label="7-Day Study Time and XP Gain Analytics"
      className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 shadow-xs space-y-5"
    >
      {/* Section Header & View Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-stone-100">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
            <BarChart3 className="w-3.5 h-3.5 text-indigo-900" />
            <span>7-Day Performance Trajectory</span>
            <span aria-hidden="true">·</span>
            <span className="font-serif">週間学習ログ</span>
          </div>
          <h2 className="text-lg font-bold text-stone-900 tracking-tight">
            Study Time & XP Gain (Last 7 Days)
          </h2>
          <p className="text-xs text-stone-500">
            Track daily Japanese immersion minutes alongside experience points earned from SRS drills and mock exams.
          </p>
        </div>

        {/* Chart Series Mode Toggle */}
        <div className="flex items-center bg-stone-100 p-0.5 rounded-lg border border-stone-200 text-xs self-start lg:self-auto">
          <button
            type="button"
            onClick={() => setViewMode('combined')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
              viewMode === 'combined'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Combined
          </button>
          <button
            type="button"
            onClick={() => setViewMode('time')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
              viewMode === 'time'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            Study Time
          </button>
          <button
            type="button"
            onClick={() => setViewMode('xp')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
              viewMode === 'xp'
                ? 'bg-white text-stone-900 font-semibold shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            XP Gain
          </button>
        </div>
      </div>

      {/* 7-Day KPI Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="p-3.5 rounded-xl bg-stone-50/80 border border-stone-200/80">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
            <Clock className="w-3.5 h-3.5 text-indigo-900" />
            <span>7-Day Study Time</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-bold text-stone-900 font-mono tabular-nums">
              {summary.totalMinutes}
            </span>
            <span className="text-xs text-stone-500">mins</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-emerald-50/50 border border-emerald-200/70">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-800">
            <Sparkles className="w-3.5 h-3.5 text-emerald-700" />
            <span>7-Day XP Gained</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-bold text-emerald-800 font-mono tabular-nums">
              +{summary.totalXp.toLocaleString()}
            </span>
            <span className="text-xs text-emerald-700">XP</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-stone-50/80 border border-stone-200/80">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-stone-500">
            <TrendingUp className="w-3.5 h-3.5 text-stone-700" />
            <span>Daily Average</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5">
            <span className="text-xl font-bold text-stone-900 font-mono tabular-nums">
              {summary.avgMinutes}
            </span>
            <span className="text-xs text-stone-500">mins / day</span>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-indigo-50/50 border border-indigo-200/70">
          <div className="text-[11px] font-medium text-indigo-900">Peak Output Day</div>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="text-base font-bold text-indigo-950">
              {summary.bestDay ? `${summary.bestDay.dayLabel} (${summary.bestDay.shortDate})` : '—'}
            </span>
            <span className="text-xs font-mono font-semibold text-indigo-900 tabular-nums">
              {summary.bestDay ? `+${summary.bestDay.xpGained} XP` : ''}
            </span>
          </div>
        </div>
      </div>

      {/* Legend Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-stone-600 px-1">
        <div className="flex flex-wrap items-center gap-4">
          {viewMode !== 'xp' && (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-3 h-3 rounded-xs bg-indigo-900 inline-block" />
              <span>Study Time (minutes)</span>
            </span>
          )}
          {viewMode !== 'time' && (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
              <span>XP Gained</span>
            </span>
          )}
          {viewMode !== 'xp' && (
            <span className="inline-flex items-center gap-1.5 text-stone-500">
              <span className="w-4 border-t-2 border-dashed border-amber-500 inline-block" />
              <span>Daily Goal ({dailyMinutesTarget}m)</span>
            </span>
          )}
        </div>
        <span className="text-[11px] text-stone-400">
          Hover or tap a day for detailed breakdown
        </span>
      </div>

      {/* Recharts Dual-Metric Visualization */}
      <div className="w-full h-72 sm:h-80 min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={chartData}
            margin={{ top: 12, right: 12, left: -12, bottom: 4 }}
          >
            <defs>
              <linearGradient id="xpAreaGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#059669" stopOpacity={0.22} />
                <stop offset="95%" stopColor="#059669" stopOpacity={0.01} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e7e5e4" />

            <XAxis
              dataKey="dayLabel"
              axisLine={false}
              tickLine={false}
              tick={{ fill: '#57534e', fontSize: 12, fontWeight: 500 }}
              dy={8}
            />

            {viewMode !== 'xp' && (
              <YAxis
                yAxisId="left"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#57534e', fontSize: 11 }}
                unit="m"
                allowDecimals={false}
              />
            )}

            {viewMode !== 'time' && (
              <YAxis
                yAxisId="right"
                orientation={viewMode === 'xp' ? 'left' : 'right'}
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#047857', fontSize: 11 }}
                allowDecimals={false}
              />
            )}

            <Tooltip
              content={<ChartTooltip />}
              cursor={{ fill: '#f5f5f4', opacity: 0.7 }}
            />

            {viewMode !== 'xp' && (
              <ReferenceLine
                yAxisId="left"
                y={dailyMinutesTarget}
                stroke="#f59e0b"
                strokeDasharray="4 4"
                strokeWidth={1.5}
              />
            )}

            {viewMode !== 'xp' && (
              <Bar
                yAxisId="left"
                dataKey="studyMinutes"
                name="Study Time (mins)"
                fill="#312e81"
                radius={[6, 6, 0, 0]}
                maxBarSize={38}
              />
            )}

            {viewMode !== 'time' && (
              <Area
                yAxisId="right"
                type="monotone"
                dataKey="xpGained"
                name="XP Gained"
                stroke="#059669"
                strokeWidth={2.5}
                fill="url(#xpAreaGradient)"
                dot={{ r: 4, fill: '#059669', stroke: '#ffffff', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: '#047857', stroke: '#ffffff', strokeWidth: 2 }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
};
