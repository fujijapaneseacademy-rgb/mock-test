import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { calculateSM2 } from '../src/utils/srsEngine';
import { computeDashboardReadiness, computePast7DaysActivity } from '../src/utils/dashboardMetrics';
import generatedResources from '../src/data/generatedResources.json';
import { mockExamsList } from '../src/data/mockExamsData';
import { natTestExamsList } from '../src/data/natTestExamsData';
import { onRequest } from '../functions/api/[[path]]';
import { SRSCard, StudentProfile } from '../src/types';

// 1. SRS Engine: Lapse preserves easeFactor; grade >= 3 updates easeFactor
{
  const baseCard: SRSCard = {
    id: 'test-card-1',
    level: 'N5',
    category: 'vocabulary',
    term: '食べる',
    reading: 'たべる',
    romaji: 'taberu',
    meaning: 'to eat',
    pitchAccent: '[2] Nakadaka',
    partOfSpeech: 'Ichidan verb',
    exampleJp: '朝ご飯を食べます。',
    exampleFurigana: '朝(あさ)ご飯(はん)を食(た)べます。',
    exampleEn: 'I eat breakfast.',
    interval: 12,
    repetition: 3,
    easeFactor: 2.35,
    dueDate: new Date().toISOString(),
    lastReviewed: null,
    state: 'review',
  };

  const lapse = calculateSM2(baseCard, 1);
  assert.equal(lapse.repetition, 0, 'Lapse must reset repetition to 0');
  assert.equal(lapse.interval, 1, 'Lapse must reset interval to 1');
  assert.equal(lapse.state, 'learning', 'Lapse must set state to learning');
  assert.equal(lapse.easeFactor, 2.35, 'Lapse (grade < 3) must preserve easeFactor');

  const easy = calculateSM2(baseCard, 5);
  assert.equal(easy.repetition, 4, 'Grade 5 must increment repetition');
  assert.ok(easy.easeFactor > 2.35, 'Grade 5 must increase easeFactor');
}

// 2. generatedResources.json: unique IDs and existing files in public/
{
  const resources = generatedResources.resources;
  assert.ok(resources.length >= 2, 'Expected at least 2 generated resources');
  const ids = resources.map((r) => r.id);
  const uniqueIds = new Set(ids);
  assert.equal(uniqueIds.size, ids.length, 'All resource IDs must be unique');

  for (const r of resources) {
    const decodedRel = decodeURIComponent(r.url.replace(/^\/downloads\//, ''));
    const diskPath = path.join(process.cwd(), 'public', 'downloads', decodedRel);
    assert.ok(fs.existsSync(diskPath), `Missing file on disk for ${r.url}`);
  }
}

// 3. DashboardView / dashboardMetrics: zero-history honest state
{
  const emptyProfile: StudentProfile = {
    id: 'guest',
    name: 'Student',
    email: 'student@example.com',
    targetLevel: 'N5',
    currentStreak: 0,
    longestStreak: 0,
    lastStudyDate: '',
    totalXp: 0,
    cardsReviewedToday: 0,
    todayReviewsTarget: 20,
    dailyGoalType: 'cards',
    dailyCardsTarget: 20,
    dailyMinutesTarget: 15,
    minutesStudiedToday: 0,
    trialStartDate: new Date().toISOString(),
    trialDurationDays: 14,
    isSubscribed: false,
    studyHistory: [],
  };

  const newCards: SRSCard[] = [
    {
      id: 'c1',
      level: 'N5',
      category: 'vocabulary',
      term: '水',
      reading: 'みず',
      romaji: 'mizu',
      meaning: 'water',
      pitchAccent: '[0]',
      partOfSpeech: 'Noun',
      exampleJp: '水を飲みます。',
      exampleFurigana: '水(みず)を飲(の)みます。',
      exampleEn: 'I drink water.',
      interval: 0,
      repetition: 0,
      easeFactor: 2.5,
      dueDate: new Date().toISOString(),
      lastReviewed: null,
      state: 'new',
    },
  ];

  const readiness = computeDashboardReadiness(newCards, [], 'N5');
  assert.equal(readiness.hasExamResults, false);
  assert.equal(readiness.avgExamScore, null);
  assert.equal(readiness.grammarReadiness, null);
  assert.equal(readiness.readingReadiness, null);
  assert.equal(readiness.vocabReadiness, 0);
  assert.equal(readiness.overallReadiness, 0);

  const activity = computePast7DaysActivity(emptyProfile, new Date('2026-12-01T10:00:00Z'));
  assert.equal(activity.hasStudyHistory, false);
  assert.equal(activity.days.length, 7);
  assert.ok(activity.days.every((d) => d.count === 0), 'Zero-history days must all be 0');
}

// 4. Exam datasets: balanced correctIndex, distractorAnalysis alignment, and NAT-TEST totals
{
  for (const exam of [...mockExamsList, ...natTestExamsList]) {
    const counts = [0, 0, 0, 0];
    let qSum = 0;
    let secSum = 0;
    for (const sec of exam.sections) {
      secSum += sec.maxPoints;
      let secQ = 0;
      for (const q of sec.questions) {
        qSum += q.points;
        secQ += q.points;
        if (q.type === 'mcq' && typeof q.correctIndex === 'number') {
          counts[q.correctIndex]++;
          const da = q.researchData?.distractorAnalysis;
          if (da) {
            const match = da.find((d) => d.isCorrect);
            assert.ok(match, `Missing correct distractorAnalysis in ${q.id}`);
            assert.equal(match.optionIndex, q.correctIndex, `distractorAnalysis index mismatch in ${q.id}`);
            assert.equal(match.optionText, q.options?.[q.correctIndex], `distractorAnalysis text mismatch in ${q.id}`);
          }
        }
      }
      assert.equal(secQ, sec.maxPoints, `Section maxPoints mismatch in ${sec.id}`);
      assert.ok((sec.passingScore || 0) <= sec.maxPoints, `Section passingScore exceeds maxPoints in ${sec.id}`);
    }
    assert.equal(qSum, exam.totalPoints, `Exam totalPoints mismatch in ${exam.id}`);
    assert.equal(secSum, exam.totalPoints, `Exam section sum mismatch in ${exam.id}`);
    assert.ok(exam.passingScore <= exam.totalPoints, `Exam passingScore exceeds totalPoints in ${exam.id}`);
    assert.ok(counts.filter((c) => c > 0).length >= 3, `correctIndex bias detected in ${exam.id}: ${counts}`);
  }
}

// 5. /api/download handler: path-traversal rejection & valid asset fetch
{
  const mockEnv = {
    ASSETS: {
      fetch: async (input: RequestInfo | URL) => {
        const reqUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const pathname = new URL(reqUrl).pathname;
        if (pathname === '/downloads/N5/Hiragana-Memory-Hint-Worksheet-Booklet-A.pdf') {
          return new Response('PDFDATA', { status: 200, headers: { 'Content-Type': 'application/pdf' } });
        }
        return new Response('Not found', { status: 404 });
      },
    },
  };

  const traversalRes = await onRequest({
    request: new Request('https://example.com/api/download?file=../../etc/passwd'),
    env: mockEnv,
    params: { path: ['download'] },
  });
  assert.equal(traversalRes.status, 400, 'Path traversal must be rejected with 400');

  const validRes = await onRequest({
    request: new Request('https://example.com/api/download?file=N5/Hiragana-Memory-Hint-Worksheet-Booklet-A.pdf'),
    env: mockEnv,
    params: { path: ['download'] },
  });
  assert.equal(validRes.status, 200, 'Valid download must return 200');
  assert.equal(
    validRes.headers.get('Content-Disposition'),
    'attachment; filename="Hiragana-Memory-Hint-Worksheet-Booklet-A.pdf"'
  );
}

console.log('All Phase 3 runtime verification checks passed!');
