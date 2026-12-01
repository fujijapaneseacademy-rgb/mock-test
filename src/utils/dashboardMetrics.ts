import { ExamResult, JLPTLevel, SRSCard, StudentProfile } from '../types';
import { getSRSMetrics } from './srsEngine';

export interface DashboardReadiness {
  hasExamResults: boolean;
  avgExamScore: number | null;
  vocabReadiness: number;
  grammarReadiness: number | null;
  readingReadiness: number | null;
  overallReadiness: number;
}

export interface StudyDaySummary {
  date: string;
  day: string;
  count: number;
  completed: boolean;
  isToday: boolean;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function computeDashboardReadiness(
  cards: SRSCard[],
  results: ExamResult[],
  selectedLevel: JLPTLevel
): DashboardReadiness {
  const metrics = getSRSMetrics(cards, selectedLevel);
  const natEquivalent = `${selectedLevel.replace('N', '')}Q`;
  const levelResults = results.filter(
    (r) => r.level === selectedLevel || r.level === natEquivalent
  );

  const vocabReadiness =
    metrics.total > 0
      ? Math.min(
          100,
          Math.round(
            ((metrics.mastered * 1.0 + metrics.review * 0.7 + metrics.learning * 0.25) /
              metrics.total) *
              100
          )
        )
      : 0;

  if (levelResults.length === 0) {
    return {
      hasExamResults: false,
      avgExamScore: null,
      vocabReadiness,
      grammarReadiness: null,
      readingReadiness: null,
      overallReadiness: vocabReadiness > 0 ? Math.round(vocabReadiness * 0.4) : 0,
    };
  }

  const avgExamScore = Math.round(
    levelResults.reduce((acc, r) => acc + r.percentage, 0) / levelResults.length
  );

  const grammarSections = levelResults.flatMap((r) =>
    (r.sectionBreakdown || []).filter((s) =>
      /grammar|文法|language knowledge/i.test(`${s.sectionTitle} ${s.japaneseTitle}`)
    )
  );
  const readingSections = levelResults.flatMap((r) =>
    (r.sectionBreakdown || []).filter((s) =>
      /reading|読解/i.test(`${s.sectionTitle} ${s.japaneseTitle}`)
    )
  );

  const grammarReadiness =
    grammarSections.length > 0
      ? Math.round(
          grammarSections.reduce((acc, s) => acc + s.percentage, 0) / grammarSections.length
        )
      : avgExamScore;

  const readingReadiness =
    readingSections.length > 0
      ? Math.round(
          readingSections.reduce((acc, s) => acc + s.percentage, 0) / readingSections.length
        )
      : avgExamScore;

  const overallReadiness = Math.min(
    100,
    Math.round(vocabReadiness * 0.4 + grammarReadiness * 0.3 + readingReadiness * 0.3)
  );

  return {
    hasExamResults: true,
    avgExamScore,
    vocabReadiness,
    grammarReadiness,
    readingReadiness,
    overallReadiness,
  };
}

export function computePast7DaysActivity(
  profile: StudentProfile,
  referenceDate: Date = new Date()
): { days: StudyDaySummary[]; hasStudyHistory: boolean } {
  const historyMap = new Map<string, number>();
  for (const entry of profile.studyHistory || []) {
    historyMap.set(entry.date, (historyMap.get(entry.date) || 0) + entry.reviewsCount);
  }

  const todayStr = referenceDate.toISOString().split('T')[0];
  const dailyGoal = Math.max(1, profile.dailyCardsTarget || 20);
  const days: StudyDaySummary[] = [];

  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(referenceDate);
    d.setDate(d.getDate() - offset);
    const dateStr = d.toISOString().split('T')[0];
    const isToday = dateStr === todayStr;
    const historyCount = historyMap.get(dateStr) || 0;
    const count = isToday ? Math.max(historyCount, profile.cardsReviewedToday || 0) : historyCount;

    days.push({
      date: dateStr,
      day: DAY_NAMES[d.getDay()],
      count,
      completed: count >= dailyGoal || (isToday && count > 0),
      isToday,
    });
  }

  const hasStudyHistory =
    days.some((d) => d.count > 0) || (profile.studyHistory?.length ?? 0) > 0;

  return { days, hasStudyHistory };
}
