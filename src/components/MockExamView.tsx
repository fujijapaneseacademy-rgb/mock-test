import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { MockExam, ExamResult, StudentProfile, ExamQuestion, SectionScoreReport, ExamTrack } from '../types';
import {
  playJapaneseAudio,
  parseJLPTDialogueScript,
  playJLPTDialogue,
  stopJapaneseAudio,
  JLPT_LEVEL_SPEED,
} from '../utils/audioSpeech';
import { ExamResearchDrawer } from './ExamResearchDrawer';
import {
  Clock,
  Sparkles,
  BookOpen,
  CheckCircle2,
  AlertCircle,
  Flag,
  HelpCircle,
  Volume2,
  ChevronRight,
  ChevronLeft,
  RotateCcw,
  Award,
  Layers,
  ArrowRight,
  Check,
  X,
  FileText,
} from 'lucide-react';

interface MockExamViewProps {
  exam: MockExam;
  allExamsList: MockExam[];
  profile: StudentProfile;
  onSelectExam: (exam: MockExam) => void;
  onSubmitExam: (result: ExamResult) => void;
  onCancel: () => void;
}

export const MockExamView: React.FC<MockExamViewProps> = ({
  exam,
  allExamsList,
  profile,
  onSelectExam,
  onSubmitExam,
  onCancel,
}) => {
  // Test-taking mode: 'timed-exam' vs 'study-research'
  const [testMode, setTestMode] = useState<'timed-exam' | 'study-research'>('timed-exam');

  const [activeSectionIndex, setActiveSectionIndex] = useState<number>(0);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [openEndedAnswers, setOpenEndedAnswers] = useState<Record<string, string>>({});
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});
  const [timeRemainingSeconds, setTimeRemainingSeconds] = useState<number>(exam.durationMinutes * 60);
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState<boolean>(false);
  const [speechSpeed, setSpeechSpeed] = useState<number>(1.0);
  const [playedListeningIds, setPlayedListeningIds] = useState<Record<string, boolean>>({});

  // Question Research Drawer State
  const [researchTargetQuestion, setResearchTargetQuestion] = useState<ExamQuestion | null>(null);
  const [isResearchDrawerOpen, setIsResearchDrawerOpen] = useState<boolean>(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  // Post-submission review mode
  const [submittedResult, setSubmittedResult] = useState<ExamResult | null>(null);

  const deadlineRef = useRef<number | null>(null);
  const timeRemainingRef = useRef<number>(exam.durationMinutes * 60);
  const handleSubmitRef = useRef<() => void>(() => {});
  const autoSubmittedRef = useRef<boolean>(false);

  useEffect(() => {
    timeRemainingRef.current = timeRemainingSeconds;
  }, [timeRemainingSeconds]);

  // Filter exams by active track (JLPT vs NAT-TEST)
  const currentTrack: ExamTrack = exam.track || 'jlpt';

  const trackExams = useMemo(() => {
    return allExamsList.filter((e) => (e.track || 'jlpt') === currentTrack);
  }, [allExamsList, currentTrack]);

  const activeSection = exam.sections[activeSectionIndex] || exam.sections[0];

  // Flatten all questions
  const allQuestions = useMemo(
    () => exam.sections.flatMap((s) => s.questions),
    [exam.sections]
  );
  const mcqQuestions = useMemo(
    () => allQuestions.filter((q) => q.type === 'mcq'),
    [allQuestions]
  );
  const openEndedQuestions = useMemo(
    () => allQuestions.filter((q) => q.type === 'open-ended'),
    [allQuestions]
  );

  const answeredCount =
    Object.keys(mcqAnswers).length +
    Object.values(openEndedAnswers).filter((v) => v.trim().length > 0).length;

  // Countdown timer for Timed Exam Mode using absolute deadline + visibilitychange sync
  useEffect(() => {
    if (testMode !== 'timed-exam' || isTimerPaused || submittedResult !== null) {
      deadlineRef.current = null;
      return;
    }

    autoSubmittedRef.current = false;
    deadlineRef.current = Date.now() + timeRemainingRef.current * 1000;

    const syncTimer = () => {
      if (deadlineRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
      setTimeRemainingSeconds(remaining);
      if (remaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleSubmitRef.current();
      }
    };

    syncTimer();
    const timer = setInterval(syncTimer, 1000);
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncTimer();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [testMode, isTimerPaused, submittedResult, exam.id]);

  // Prevent mid-exam answer/explanation leaks in active timed-exam mode
  useEffect(() => {
    if (testMode === 'timed-exam' && submittedResult === null) {
      setIsResearchDrawerOpen(false);
      setResearchTargetQuestion(null);
    }
  }, [testMode, submittedResult]);

  // When active exam changes, reset timers, answers & stop audio
  useEffect(() => {
    stopJapaneseAudio();
    setIsPlayingAudio(false);
    setPlayedListeningIds({});
    const initialSeconds = exam.durationMinutes * 60;
    timeRemainingRef.current = initialSeconds;
    deadlineRef.current = Date.now() + initialSeconds * 1000;
    autoSubmittedRef.current = false;
    setTimeRemainingSeconds(initialSeconds);
    setMcqAnswers({});
    setOpenEndedAnswers({});
    setFlaggedQuestions({});
    setActiveSectionIndex(0);
    setSubmittedResult(null);
    setIsResearchDrawerOpen(false);
    setResearchTargetQuestion(null);
  }, [exam.id, exam.durationMinutes]);

  // Stop any ongoing audio on component unmount
  useEffect(() => {
    return () => {
      stopJapaneseAudio();
    };
  }, []);

  const formatTimer = (totalSeconds: number) => {
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setMcqAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleOpenEndedChange = (questionId: string, text: string) => {
    setOpenEndedAnswers((prev) => ({ ...prev, [questionId]: text }));
  };

  const handleToggleFlag = (questionId: string) => {
    setFlaggedQuestions((prev) => ({ ...prev, [questionId]: !prev[questionId] }));
  };

  const handlePlayAudio = async (questionId: string, text?: string, audioUrl?: string) => {
    if ((!text && !audioUrl) || isPlayingAudio) return;

    const isStrictTimedMode = testMode === 'timed-exam' && submittedResult === null;
    if (isStrictTimedMode && playedListeningIds[questionId]) {
      return;
    }

    if (isStrictTimedMode) {
      setPlayedListeningIds((prev) => ({ ...prev, [questionId]: true }));
    }

    const effectiveSpeed = isStrictTimedMode
      ? JLPT_LEVEL_SPEED[exam.level] || 1.0
      : speechSpeed;

    setIsPlayingAudio(true);
    try {
      if (audioUrl) {
        await new Promise<void>((resolve) => {
          const audio = new Audio(audioUrl);
          audio.playbackRate = effectiveSpeed;
          audio.onended = () => resolve();
          audio.onerror = () => resolve();
          audio.play().catch(() => resolve());
        });
        return;
      }

      if (text) {
        const dialogueLines = parseJLPTDialogueScript(text);
        if (dialogueLines.length > 0) {
          await playJLPTDialogue(dialogueLines, effectiveSpeed);
        } else {
          await playJapaneseAudio(text, effectiveSpeed);
        }
      }
    } finally {
      setIsPlayingAudio(false);
    }
  };

  const handleOpenResearch = (question: ExamQuestion) => {
    if (testMode === 'timed-exam' && submittedResult === null) return;
    setResearchTargetQuestion(question);
    setIsResearchDrawerOpen(true);
  };

  // Switch Track (JLPT vs NAT-TEST)
  const handleSwitchTrack = (newTrack: ExamTrack) => {
    const matchingExam = allExamsList.find((e) => (e.track || 'jlpt') === newTrack);
    if (matchingExam) {
      onSelectExam(matchingExam);
    }
  };

  // Submit & evaluate exam with official sectional cutoffs
  const handleSubmit = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    try {
      let mcqEarned = 0;
      const failedSections: string[] = [];

      // Calculate sectional breakdown and cutoff benchmarks
      const sectionBreakdown: SectionScoreReport[] = exam.sections.map((section) => {
        let sEarned = 0;
        let sTotal = 0;

        section.questions.forEach((q) => {
          sTotal += q.points;
          if (q.type === 'mcq' && mcqAnswers[q.id] === q.correctIndex) {
            sEarned += q.points;
            mcqEarned += q.points;
          }
        });

        // Determine sectional minimum threshold
        // For NAT-TEST: Minimum 25% in each section
        // For JLPT: Minimum 19/60 (31.6%) in each section
        const minPassPct = section.minPassPercentage || (exam.track === 'nat_test' ? 25 : 31.6);
        const minRequiredPoints = Math.ceil((minPassPct / 100) * sTotal);
        const sectionPct = sTotal > 0 ? Math.round((sEarned / sTotal) * 100) : 100;
        const passedCutoff = sEarned >= minRequiredPoints;

        if (!passedCutoff) {
          failedSections.push(section.title);
        }

        return {
          sectionId: section.id,
          sectionTitle: section.title,
          japaneseTitle: section.japaneseTitle,
          earned: sEarned,
          total: sTotal,
          percentage: sectionPct,
          passedCutoff,
          minRequiredPoints,
        };
      });

      const actualTotalPoints =
        sectionBreakdown.reduce((sum, s) => sum + s.total, 0) || exam.totalPoints;
      const passRatio = exam.passingScore / Math.max(1, exam.totalPoints);
      const effectivePassingScore = Math.round(actualTotalPoints * passRatio);

      let totalEarned = mcqEarned;
      let percentage = actualTotalPoints > 0 ? Math.round((totalEarned / actualTotalPoints) * 100) : 0;
      let passedOverall = totalEarned >= effectivePassingScore;
      let passedSectionalCutoff = failedSections.length === 0;
      let passedFinal = passedOverall && passedSectionalCutoff;

      const timeSpent = exam.durationMinutes * 60 - timeRemainingSeconds;

      // Call AI diagnostic endpoint
      let aiDiagnostic;
      let source: 'gemini-ai' | 'pedagogical-engine' = 'pedagogical-engine';

      try {
        const res = await fetch('/api/ai/diagnose', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            examTitle: exam.title,
            level: exam.level,
            track: exam.track,
            score: totalEarned,
            maxScore: exam.totalPoints,
            percentage,
            sectionScores: sectionBreakdown,
            mcqQuestions,
            userMcqAnswers: mcqAnswers,
            openEndedQuestions,
            userOpenEndedAnswers: openEndedAnswers,
          }),
        });

        if (res.ok) {
          const data = await res.json();
          if (data.diagnostic) {
            aiDiagnostic = data.diagnostic;
            source = data.source || 'gemini-ai';
          }
        }
      } catch (err) {
        console.warn('API diagnostic fetch notice, using local engine:', err);
      }

      if (!aiDiagnostic) {
        aiDiagnostic = {
          overallSummary: passedFinal
            ? `Congratulations! You cleared both the overall score (${percentage}%) and all sectional cutoff marks for ${exam.track === 'nat_test' ? 'NAT-TEST' : 'JLPT'} ${exam.level}. You are well-positioned for test day.`
            : !passedSectionalCutoff
            ? `Although your overall score is ${percentage}%, you did not meet the mandatory sectional cutoff in: ${failedSections.join(', ')}. In official ${exam.track === 'nat_test' ? 'NAT-TEST' : 'JLPT'} scoring, all sectional cutoffs must be cleared to pass.`
            : `You scored ${percentage}%. Consistent review of high-frequency grammar patterns and targeted vocabulary drills will push you over the passing threshold.`,
          scoreOutOf100: percentage,
          grammarAnalysis: `Key patterns evaluated include ${exam.level} sentence connections and predicate conditions.`,
          particleMastery: 'Pay close attention to nuance distinctions between は/が and location markers で/に.',
          kanjiVocabularyFeedback: `Solid foundation for ${exam.level}. Keep reviewing with spaced repetition to secure instant recall.`,
          openEndedCritique: openEndedQuestions.map((q) => ({
            questionPrompt: q.prompt,
            userText: openEndedAnswers[q.id] || '(No response provided)',
            correction: q.modelAnswer || '',
            feedback: 'AI feedback unavailable — compare your response against the model answer.',
          })),
          actionableSteps: [
            `Use the "Research Question" tool on each question to review grammar rules and distractors.`,
            `Complete daily SRS flashcards focused on your weakest section: ${failedSections[0] || 'Listening Comprehension'}.`,
            `Attempt another authentic timed mock exam in 5-7 days to build test endurance.`,
          ],
          targetedPracticeDrill: [
            {
              question: `Choose the correct particle for destination: 東京（　）着きました。`,
              answer: 'に',
              hint: 'Arrival at a destination requires particle に.',
            },
          ],
        };
      }

      // Factor open-ended critique scores into sectional and total points
      let finalSectionBreakdown = sectionBreakdown;
      const finalFailedSections: string[] = [];

      if (openEndedQuestions.length > 0 && Array.isArray(aiDiagnostic?.openEndedCritique)) {
        let recalculatedTotal = 0;
        finalSectionBreakdown = exam.sections.map((section, idx) => {
          const baseReport = sectionBreakdown[idx];
          let sEarned = 0;
          let sTotal = 0;

          section.questions.forEach((q) => {
            sTotal += q.points;
            if (q.type === 'mcq' && mcqAnswers[q.id] === q.correctIndex) {
              sEarned += q.points;
            } else if (q.type === 'open-ended') {
              const critique = aiDiagnostic.openEndedCritique.find(
                (c: any) => c.questionPrompt === q.prompt
              );
              const pctScore =
                typeof critique?.score === 'number'
                  ? Math.max(0, Math.min(100, critique.score))
                  : 0;
              sEarned += Math.round((pctScore / 100) * q.points);
            }
          });

          recalculatedTotal += sEarned;
          const minRequiredPoints = baseReport.minRequiredPoints;
          const sectionPct = sTotal > 0 ? Math.round((sEarned / sTotal) * 100) : 100;
          const passedCutoff = sEarned >= minRequiredPoints;
          if (!passedCutoff) {
            finalFailedSections.push(section.title);
          }

          return {
            ...baseReport,
            earned: sEarned,
            total: sTotal,
            percentage: sectionPct,
            passedCutoff,
          };
        });

        totalEarned = recalculatedTotal;
        percentage = exam.totalPoints > 0 ? Math.round((totalEarned / exam.totalPoints) * 100) : 0;
        passedOverall = totalEarned >= exam.passingScore;
        passedSectionalCutoff = finalFailedSections.length === 0;
        passedFinal = passedOverall && passedSectionalCutoff;
      }

      const result: ExamResult = {
        id: `RES_${Date.now()}`,
        examId: exam.id,
        track: exam.track || 'jlpt',
        level: exam.level,
        examTitle: exam.title,
        testMode,
        timestamp: new Date().toISOString(),
        score: totalEarned,
        maxScore: exam.totalPoints,
        percentage,
        passedOverall,
        passedSectionalCutoff,
        passedFinal,
        failedSections: openEndedQuestions.length > 0 ? finalFailedSections : failedSections,
        certificateNumber: `FUJI-${(exam.track || 'jlpt').toUpperCase()}-${Date.now().toString().slice(-6)}`,
        timeSpentSeconds: timeSpent,
        sectionBreakdown: finalSectionBreakdown,
        userMcqAnswers: mcqAnswers,
        userOpenEndedAnswers: openEndedAnswers,
        flaggedQuestions: Object.keys(flaggedQuestions).filter((id) => flaggedQuestions[id]),
        aiDiagnostic,
        source,
      };

      setSubmittedResult(result);
      onSubmitExam(result);
    } catch (error) {
      console.error('Submission error:', error);
    } finally {
      setIsSubmitting(false);
    }
  }, [exam, isSubmitting, mcqAnswers, mcqQuestions, openEndedAnswers, openEndedQuestions, flaggedQuestions, timeRemainingSeconds, testMode, onSubmitExam]);

  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  }, [handleSubmit]);

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-20 px-3 sm:px-4">
      {/* Top Banner: Track Selector & Test Mode Switcher */}
      <div className="bg-white dark:bg-stone-800/90 rounded-2xl border border-stone-200 dark:border-stone-700/80 p-4 sm:p-5 shadow-xs space-y-4">
        {/* Track Switching Tabs (JLPT vs NAT-TEST) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-700/60 pb-3">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-400">Exam Track:</span>
            <div className="inline-flex rounded-lg bg-stone-100 dark:bg-stone-900 p-1 border border-stone-200 dark:border-stone-800">
              <button
                onClick={() => handleSwitchTrack('jlpt')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                  currentTrack === 'jlpt'
                    ? 'bg-indigo-900 text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <span>🇯🇵 JLPT Track</span>
                <span className="text-[10px] opacity-80">(N5–N1)</span>
              </button>
              <button
                onClick={() => handleSwitchTrack('nat_test')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                  currentTrack === 'nat_test'
                    ? 'bg-rose-900 text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-white'
                }`}
              >
                <span>🌸 NAT-TEST Track</span>
                <span className="text-[10px] opacity-80">(5Q–1Q)</span>
              </button>
            </div>
          </div>

          {/* Test Mode Switcher (Timed Exam vs Study Research) */}
          <div className="flex items-center space-x-2">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-400">Mode:</span>
            <div className="inline-flex rounded-lg bg-stone-100 dark:bg-stone-900 p-1 border border-stone-200 dark:border-stone-800 text-xs">
              <button
                onClick={() => setTestMode('timed-exam')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center space-x-1 ${
                  testMode === 'timed-exam'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                <Clock className="w-3.5 h-3.5 text-indigo-600" />
                <span>Timed Exam Mode</span>
              </button>
              <button
                onClick={() => setTestMode('study-research')}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors flex items-center space-x-1 ${
                  testMode === 'study-research'
                    ? 'bg-white dark:bg-stone-800 text-stone-900 dark:text-white shadow-xs'
                    : 'text-stone-500 hover:text-stone-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Study & Research Mode</span>
              </button>
            </div>
          </div>
        </div>

        {/* Level Quick Switcher for Current Track */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center space-x-1.5">
            <span className="text-xs font-semibold text-stone-500 mr-1">Available Levels:</span>
            {trackExams.map((ex) => {
              const isSelected = ex.id === exam.id;
              return (
                <button
                  key={ex.id}
                  onClick={() => onSelectExam(ex)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    isSelected
                      ? currentTrack === 'nat_test'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'bg-indigo-900 text-white shadow-xs'
                      : 'bg-stone-100 dark:bg-stone-900 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-800'
                  }`}
                >
                  {ex.level}
                </button>
              );
            })}
          </div>

          {/* Equivalence Tag */}
          {exam.equivalentLevelLabel && (
            <span className="text-[11px] font-medium text-stone-500 bg-stone-50 dark:bg-stone-900 px-2.5 py-1 rounded-md border border-stone-200 dark:border-stone-800">
              {exam.equivalentLevelLabel}
            </span>
          )}
        </div>
      </div>

      {/* Main Exam Hall Controls Header */}
      <div className="bg-white dark:bg-stone-800/95 rounded-2xl border border-stone-200 dark:border-stone-700/80 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 sticky top-18 z-30 backdrop-blur-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-stone-500">
            <button
              onClick={onCancel}
              className="text-stone-700 dark:text-stone-300 hover:text-stone-900 dark:hover:text-white font-semibold cursor-pointer"
            >
              ← Back to Dashboard
            </button>
            <span>•</span>
            <span className="font-bold text-indigo-700 dark:text-indigo-400">
              {currentTrack === 'nat_test' ? 'NAT-TEST' : 'JLPT'} {exam.level}
            </span>
            <span>•</span>
            <span className="font-mono text-stone-400">{exam.totalPoints} pts total</span>
          </div>
          <h1 className="text-base sm:text-lg font-bold text-stone-900 dark:text-white">
            {exam.title}
          </h1>
          <p className="text-[11px] text-stone-500 dark:text-stone-400">
            Passing Criteria: {exam.sectionalCutoffRule}
          </p>
        </div>

        {/* Live Controls */}
        <div className="flex items-center gap-3 w-full md:w-auto justify-between md:justify-end">
          {/* Timer Clock (Only in Timed Mode) */}
          {testMode === 'timed-exam' ? (
            <div className="flex items-center space-x-2 bg-stone-100 dark:bg-stone-900 px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-800">
              <Clock className="w-4 h-4 text-stone-500" />
              <span
                className={`font-mono font-bold text-sm tabular-nums ${
                  timeRemainingSeconds < 300
                    ? 'text-rose-600 animate-pulse'
                    : 'text-stone-900 dark:text-stone-100'
                }`}
              >
                {formatTimer(timeRemainingSeconds)}
              </span>
            </div>
          ) : (
            <div className="flex items-center space-x-1.5 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 px-3 py-1.5 rounded-xl border border-amber-200 dark:border-amber-900/60 text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Research Mode Active</span>
            </div>
          )}

          {/* Answered Progress */}
          <div className="text-xs text-stone-500 dark:text-stone-400 font-mono tabular-nums">
            {answeredCount}/{allQuestions.length} done
          </div>

          {/* Submit / Finish Button */}
          {submittedResult === null ? (
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-4 py-2 text-xs font-bold text-white bg-indigo-900 hover:bg-indigo-800 rounded-xl transition-colors cursor-pointer shadow-xs disabled:opacity-50 flex items-center space-x-1"
            >
              <span>{isSubmitting ? 'Grading...' : 'Submit & Grade'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={() => {
                const initialSeconds = exam.durationMinutes * 60;
                timeRemainingRef.current = initialSeconds;
                deadlineRef.current = Date.now() + initialSeconds * 1000;
                autoSubmittedRef.current = false;
                setSubmittedResult(null);
                setMcqAnswers({});
                setOpenEndedAnswers({});
                setTimeRemainingSeconds(initialSeconds);
              }}
              className="px-4 py-2 text-xs font-bold text-indigo-900 dark:text-indigo-200 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 rounded-xl transition-colors cursor-pointer border border-indigo-200 dark:border-indigo-800 flex items-center space-x-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Retake Exam</span>
            </button>
          )}
        </div>
      </div>

      {/* Official Score Certificate Result Banner (Displayed after submission) */}
      {submittedResult && (
        <div className="bg-white dark:bg-stone-800 rounded-2xl border-2 border-stone-900 dark:border-stone-700 p-5 sm:p-7 shadow-lg space-y-6 animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-200 dark:border-stone-700 pb-5">
            <div className="space-y-1">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-mono font-bold uppercase tracking-wider text-stone-500">
                  Practice Attempt #{submittedResult.certificateNumber}
                </span>
                <span className="text-stone-300">•</span>
                <span className="text-xs font-semibold text-stone-500">
                  {new Date(submittedResult.timestamp).toLocaleDateString()}
                </span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-white tracking-tight">
                Fuji Practice Assessment Report ({currentTrack === 'nat_test' ? 'NAT-TEST' : 'JLPT'} {exam.level})
              </h2>
              <p className="text-xs text-stone-500">
                Fuji Japanese Academy Practice Simulation · Not an official JEES/Japan Foundation score report
              </p>
            </div>

            {/* Practice Pass/Fail Badge */}
            <div className="flex items-center space-x-4">
              <div
                className={`w-24 h-24 rounded-full border-4 flex flex-col items-center justify-center p-2 text-center rotate-3 shadow-md ${
                  submittedResult.passedFinal
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                    : 'border-rose-600 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-widest font-mono">
                  {submittedResult.passedFinal ? 'PRACTICE PASS' : 'RESULT'}
                </span>
                <span className="text-xl font-black font-sans leading-none my-1">
                  {submittedResult.passedFinal ? '合格' : '不合格'}
                </span>
                <span className="text-[9px] font-bold uppercase">
                  {submittedResult.passedFinal ? 'PASSED' : 'NOT PASSED'}
                </span>
              </div>
            </div>
          </div>

          {/* Scaled Score & Sectional Breakdown Matrix */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="md:col-span-1 bg-stone-50 dark:bg-stone-900/60 p-4 rounded-xl border border-stone-200 dark:border-stone-800 space-y-2">
              <span className="text-xs font-semibold text-stone-500 uppercase tracking-wider">
                Overall Scaled Score
              </span>
              <div className="flex items-baseline space-x-1">
                <span className="text-3xl font-black font-mono text-stone-900 dark:text-white">
                  {submittedResult.score}
                </span>
                <span className="text-sm font-mono text-stone-400">/ {submittedResult.maxScore}</span>
              </div>
              <div className="text-xs font-semibold text-stone-600 dark:text-stone-300">
                Percentage: {submittedResult.percentage}%
              </div>
              <div className="text-[11px] text-stone-400">
                Passing Cutoff: {exam.passingScore} pts ({Math.round((exam.passingScore / exam.totalPoints) * 100)}%)
              </div>
            </div>

            <div className="md:col-span-3 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {submittedResult.sectionBreakdown.map((sec, idx) => (
                <div
                  key={idx}
                  className={`p-3.5 rounded-xl border ${
                    sec.passedCutoff
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/60'
                      : 'bg-rose-50/50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-stone-900 dark:text-stone-100 truncate">
                      {sec.japaneseTitle}
                    </span>
                    {sec.passedCutoff ? (
                      <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.5 rounded">
                        Cutoff Cleared
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-rose-700 dark:text-rose-300 bg-rose-100 dark:bg-rose-900/60 px-1.5 py-0.5 rounded">
                        Below Cutoff
                      </span>
                    )}
                  </div>
                  <div className="mt-2 text-lg font-bold font-mono text-stone-900 dark:text-white">
                    {sec.earned} <span className="text-xs text-stone-400 font-normal">/ {sec.total} pts</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-stone-500 mt-1">
                    <span>Req. Benchmark: ≥ {sec.minRequiredPoints} pts</span>
                    <span
                      className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                        sec.percentage >= 75
                          ? 'bg-emerald-100 text-emerald-800'
                          : sec.percentage >= 55
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {sec.percentage >= 75 ? 'Ready' : sec.percentage >= 55 ? 'Close' : 'Not Yet'} ({sec.percentage}%)
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AI Diagnostic Commentary */}
          {submittedResult.aiDiagnostic && (
            <div className="p-4 bg-indigo-50/50 dark:bg-indigo-950/30 rounded-xl border border-indigo-100 dark:border-indigo-900/50 space-y-2">
              <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider text-indigo-950 dark:text-indigo-200">
                <Sparkles className="w-4 h-4 text-indigo-600" />
                <span>Examiner Feedback & Research Guidance:</span>
              </div>
              <p className="text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                {submittedResult.aiDiagnostic.overallSummary}
              </p>
            </div>
          )}

          <div className="p-3 bg-stone-100 dark:bg-stone-900 rounded-xl text-xs text-stone-600 dark:text-stone-400 flex flex-wrap items-center justify-between gap-2">
            <span>
              💡 <strong>Review Mode:</strong> You can now click <strong>"Research Question (研究)"</strong> on any item below to inspect syntax, grammar rules, and distractor traps.
            </span>
            <button
              onClick={() => {
                const missedQuestions = exam.sections
                  .flatMap((s) => s.questions)
                  .filter((q) => q.type === 'mcq' && submittedResult.userMcqAnswers[q.id] !== q.correctIndex);
                if (missedQuestions.length === 0) return;
                const retestExam: MockExam = {
                  ...exam,
                  id: `${exam.id}-retest-${Date.now()}`,
                  title: `${exam.title} — Missed Items Retest`,
                  durationMinutes: Math.max(5, missedQuestions.length * 2),
                  totalPoints: missedQuestions.reduce((sum, q) => sum + q.points, 0),
                  passingScore: Math.ceil(missedQuestions.reduce((sum, q) => sum + q.points, 0) * 0.6),
                  sections: [
                    {
                      id: 'retest-mistakes',
                      title: 'Mistake Retest Queue',
                      japaneseTitle: '弱点克服ドリル',
                      description: 'Targeted 1/3/7-day retest of questions missed in your previous attempt.',
                      maxPoints: missedQuestions.reduce((sum, q) => sum + q.points, 0),
                      questions: missedQuestions,
                    },
                  ],
                };
                onSelectExam(retestExam);
              }}
              className="px-3 py-1.5 rounded-lg bg-indigo-900 hover:bg-indigo-800 text-white font-bold cursor-pointer"
            >
              Retest Only My Mistakes
            </button>
          </div>
        </div>
      )}

      {/* Section Switcher Tabs & OMR Palette Bar */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-stone-200 dark:border-stone-800 text-xs font-medium">
          {exam.sections.map((section, idx) => {
            const isCurrent = activeSectionIndex === idx;
            const sectionAnswered = section.questions.filter((q) =>
              q.type === 'mcq'
                ? mcqAnswers[q.id] !== undefined
                : (openEndedAnswers[q.id] || '').trim().length > 0
            ).length;

            return (
              <button
                key={section.id}
                onClick={() => setActiveSectionIndex(idx)}
                className={`px-3 py-2 border-b-2 whitespace-nowrap transition-colors cursor-pointer flex items-center gap-2 ${
                  isCurrent
                    ? 'border-indigo-900 dark:border-indigo-400 text-indigo-950 dark:text-indigo-300 font-bold'
                    : 'border-transparent text-stone-500 hover:text-stone-900 dark:hover:text-stone-300'
                }`}
              >
                <span>{section.japaneseTitle}</span>
                <span className="text-[11px] font-mono tabular-nums text-stone-400">
                  ({sectionAnswered}/{section.questions.length})
                </span>
              </button>
            );
          })}
        </div>

        {/* OMR Bubble Palette (Quick Question Navigation) */}
        <div className="bg-white dark:bg-stone-800 p-3 rounded-xl border border-stone-200 dark:border-stone-700/80 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-stone-500 mr-2 text-[11px]">OMR Palette:</span>
          {activeSection.questions.map((q, idx) => {
            const isAnswered =
              q.type === 'mcq'
                ? mcqAnswers[q.id] !== undefined
                : (openEndedAnswers[q.id] || '').trim().length > 0;
            const isFlagged = flaggedQuestions[q.id];
            const isCorrect = submittedResult && mcqAnswers[q.id] === q.correctIndex;

            return (
              <a
                key={q.id}
                href={`#question-${q.id}`}
                className={`w-7 h-7 rounded-lg font-mono text-xs font-bold flex items-center justify-center transition-all ${
                  submittedResult
                    ? isCorrect
                      ? 'bg-emerald-600 text-white'
                      : 'bg-rose-600 text-white'
                    : isFlagged
                    ? 'bg-amber-400 text-stone-900 border-2 border-amber-600'
                    : isAnswered
                    ? 'bg-indigo-900 text-white dark:bg-indigo-600'
                    : 'bg-stone-100 text-stone-600 dark:bg-stone-700 dark:text-stone-300 hover:bg-stone-200'
                }`}
                title={`Question ${idx + 1}`}
              >
                {idx + 1}
              </a>
            );
          })}
        </div>
      </div>

      {/* Active Section Header */}
      <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700/80 shadow-xs flex items-center justify-between">
        <div>
          <span className="text-xs font-mono font-semibold text-indigo-700 dark:text-indigo-400 uppercase tracking-wider">
            {activeSection.title}
          </span>
          <h2 className="text-lg font-black text-stone-900 dark:text-white mt-0.5">
            {activeSection.japaneseTitle}
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            {activeSection.description}
          </p>
        </div>
      </div>

      {/* Questions List */}
      <div className="space-y-6">
        {activeSection.questions.map((q, qIndex) => {
          const isAnswered = mcqAnswers[q.id] !== undefined;
          const isFlagged = flaggedQuestions[q.id];
          const isSubmitted = submittedResult !== null;
          const userOption = mcqAnswers[q.id];
          const isCorrect = userOption === q.correctIndex;

          return (
            <div
              key={q.id}
              id={`question-${q.id}`}
              className={`bg-white dark:bg-stone-800 rounded-2xl border p-5 sm:p-7 shadow-xs space-y-4 transition-all scroll-mt-32 ${
                isSubmitted
                  ? isCorrect
                    ? 'border-emerald-300 dark:border-emerald-900/60'
                    : 'border-rose-300 dark:border-rose-900/60'
                  : 'border-stone-200 dark:border-stone-700/80'
              }`}
            >
              {/* Question Header & Research Action */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-700/60 pb-3">
                <div className="flex items-center space-x-2">
                  <span className="w-6 h-6 rounded-md bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 font-mono text-xs font-bold flex items-center justify-center">
                    {qIndex + 1}
                  </span>
                  <span className="font-bold text-stone-800 dark:text-stone-200 text-xs sm:text-sm">
                    {q.mondaiLabel || `Question ${qIndex + 1}`}
                  </span>
                  <span className="text-xs text-stone-400 font-mono">({q.points} pts)</span>
                </div>

                <div className="flex items-center space-x-2">
                  {/* Flag for review button */}
                  <button
                    onClick={() => handleToggleFlag(q.id)}
                    className={`p-1.5 rounded-lg text-xs font-semibold flex items-center space-x-1 transition-colors ${
                      isFlagged
                        ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                        : 'text-stone-400 hover:text-stone-600 dark:hover:text-stone-200'
                    }`}
                    title="Flag for later review"
                  >
                    <Flag className={`w-3.5 h-3.5 ${isFlagged ? 'fill-amber-500 text-amber-500' : ''}`} />
                    <span className="hidden sm:inline">{isFlagged ? 'Flagged' : 'Flag'}</span>
                  </button>

                  {/* Research Question Button (Always accessible in Study Mode or Post-Exam Review) */}
                  {(testMode === 'study-research' || isSubmitted) && (
                    <button
                      onClick={() => handleOpenResearch(q)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/80 text-xs font-bold transition-all flex items-center space-x-1.5 border border-indigo-200/80 dark:border-indigo-800 shadow-xs cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                      <span>Research Question (研究)</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Reading Passage if available */}
              {q.readingPassage && (
                <div className="bg-stone-50 dark:bg-stone-900/70 p-4 sm:p-5 rounded-xl border border-stone-200 dark:border-stone-800 text-sm sm:text-base leading-relaxed text-stone-800 dark:text-stone-200 whitespace-pre-wrap font-sans">
                  {q.readingPassage}
                </div>
              )}

              {/* Listening Script & Audio Player */}
              {(q.listeningScript || q.audioText || q.audioUrl) && (() => {
                const isStrictTimedMode = testMode === 'timed-exam' && submittedResult === null;
                const hasPlayedOnce = Boolean(playedListeningIds[q.id]);
                const levelSpeed = JLPT_LEVEL_SPEED[exam.level] || 1.0;

                return (
                  <div className="bg-indigo-50/60 dark:bg-indigo-950/40 p-4 rounded-xl border border-indigo-100 dark:border-indigo-900/60 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-indigo-950 dark:text-indigo-200 uppercase tracking-wider flex items-center space-x-1.5">
                        <Volume2 className="w-4 h-4 text-indigo-600" />
                        <span>Audio Listening Dialogue</span>
                      </span>

                      <div className="flex items-center space-x-2">
                        {isStrictTimedMode ? (
                          <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-[11px] font-mono text-indigo-900 dark:text-indigo-200">
                            Official Speed: {levelSpeed}x
                          </span>
                        ) : (
                          <div className="hidden sm:flex items-center space-x-1 text-xs">
                            <span className="text-stone-400 text-[11px]">Speed:</span>
                            {[0.75, 1.0, 1.25].map((spd) => (
                              <button
                                key={spd}
                                onClick={() => setSpeechSpeed(spd)}
                                className={`px-1.5 py-0.5 rounded text-[10px] font-mono cursor-pointer ${
                                  speechSpeed === spd
                                    ? 'bg-indigo-900 text-white font-bold'
                                    : 'text-stone-500 hover:bg-indigo-100'
                                }`}
                              >
                                {spd}x
                              </button>
                            ))}
                          </div>
                        )}

                        <button
                          onClick={() => handlePlayAudio(q.id, q.audioText || q.listeningScript, q.audioUrl)}
                          disabled={isPlayingAudio || (isStrictTimedMode && hasPlayedOnce)}
                          className="px-3 py-1 bg-white dark:bg-stone-800 hover:bg-stone-100 dark:hover:bg-stone-700 border border-indigo-200 dark:border-indigo-800 rounded-lg text-xs font-bold text-indigo-950 dark:text-indigo-200 flex items-center space-x-1.5 shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <Volume2 className={`w-3.5 h-3.5 ${isPlayingAudio ? 'animate-pulse text-indigo-600' : ''}`} />
                          <span>
                            {isPlayingAudio
                              ? 'Playing...'
                              : isStrictTimedMode && hasPlayedOnce
                              ? 'Played (Official 1x Limit)'
                              : 'Play Audio'}
                          </span>
                        </button>
                      </div>
                    </div>

                    {q.listeningScript && (
                      isStrictTimedMode ? (
                        <div className="flex items-center gap-2 text-xs text-indigo-900/80 dark:text-indigo-200/80 bg-white/70 dark:bg-stone-900/50 border border-indigo-100 dark:border-indigo-900/50 rounded-lg px-3 py-2">
                          <AlertCircle className="w-4 h-4 text-indigo-600 shrink-0" />
                          <span>
                            Official Timed Exam Notice: Transcript is hidden and audio is limited to 1 playback at authentic {exam.level} speed ({levelSpeed}x). Switch to Study/Research Mode or submit to view the transcript.
                          </span>
                        </div>
                      ) : (
                        <p className="text-xs text-stone-600 dark:text-stone-300 whitespace-pre-wrap font-sans">
                          {q.listeningScript}
                        </p>
                      )
                    )}
                  </div>
                );
              })()}

              {/* Question Scene Illustration (click to zoom) */}
              {q.imageUrl && (
                <div className="bg-stone-50 dark:bg-stone-900/60 p-3 rounded-xl border border-stone-200 dark:border-stone-800 inline-block">
                  <img
                    src={q.imageUrl}
                    alt={`Question ${qIndex + 1} illustration`}
                    onClick={() => setZoomImageUrl(q.imageUrl || null)}
                    className="max-h-64 rounded-lg object-contain cursor-zoom-in hover:opacity-95 transition-opacity"
                  />
                  <div className="text-[11px] text-stone-500 mt-1">Click illustration to zoom</div>
                </div>
              )}

              {/* Question Prompt */}
              <div className="text-base sm:text-lg font-medium text-stone-900 dark:text-white whitespace-pre-wrap leading-relaxed font-sans">
                {q.prompt}
              </div>

              {/* Sentence Composition Tiles (_ _ ★ _) */}
              {q.orderTiles && q.orderTiles.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 text-sm font-medium text-stone-900">
                  {q.orderTiles.map((tile, tIdx) => (
                    <span
                      key={tIdx}
                      className="px-3 py-1 rounded-lg bg-white border border-amber-300 shadow-2xs font-sans"
                    >
                      {tile}
                    </span>
                  ))}
                </div>
              )}

              {/* MCQ Options Grid */}
              {q.type === 'mcq' && q.options && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  {q.options.map((opt, optIdx) => {
                    const isSelected = userOption === optIdx;
                    const isCorrectKey = optIdx === q.correctIndex;

                    return (
                      <button
                        key={optIdx}
                        disabled={isSubmitted}
                        onClick={() => handleSelectOption(q.id, optIdx)}
                        className={`p-3.5 text-left rounded-xl border text-sm transition-all cursor-pointer flex items-center justify-between ${
                          isSubmitted && isCorrectKey
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-bold'
                            : isSubmitted && isSelected && !isCorrectKey
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-500 text-rose-900 dark:text-rose-200'
                            : isSelected
                            ? 'bg-indigo-900 text-white dark:bg-indigo-600 border-indigo-900 font-medium shadow-xs'
                            : 'bg-stone-50/70 dark:bg-stone-900/40 hover:bg-stone-100 dark:hover:bg-stone-800/80 border-stone-200 dark:border-stone-700/80 text-stone-800 dark:text-stone-200'
                        }`}
                      >
                        <div className="flex items-center space-x-3">
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold font-mono shrink-0 ${
                              isSubmitted && isCorrectKey
                                ? 'bg-emerald-600 text-white'
                                : isSubmitted && isSelected
                                ? 'bg-rose-600 text-white'
                                : isSelected
                                ? 'bg-white text-indigo-950'
                                : 'bg-stone-200 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                            }`}
                          >
                            {optIdx + 1}
                          </span>
                          <span className="flex flex-col gap-2">
                            {q.optionImages?.[optIdx] && (
                              <img
                                src={q.optionImages[optIdx]}
                                alt={`Option ${optIdx + 1}`}
                                className="max-h-28 rounded-lg object-contain bg-white p-1 border border-stone-200"
                              />
                            )}
                            <span>{opt}</span>
                          </span>
                        </div>

                        {/* Status Icon in Review Mode */}
                        {isSubmitted && isCorrectKey && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {isSubmitted && isSelected && !isCorrectKey && (
                          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Open-Ended Writing Response Box */}
              {q.type === 'open-ended' && (
                <div className="space-y-2 pt-2">
                  <label className="block text-xs font-semibold text-stone-600 dark:text-stone-300">
                    Your Written Japanese Sentence (Open-Ended Assessment):
                  </label>
                  <textarea
                    rows={4}
                    disabled={isSubmitted}
                    value={openEndedAnswers[q.id] || ''}
                    onChange={(e) => handleOpenEndedChange(q.id, e.target.value)}
                    placeholder="Type your response in Japanese (Hiragana, Katakana, and Kanji)..."
                    className="w-full p-3.5 rounded-xl border border-stone-300 dark:border-stone-700 focus:border-indigo-900 focus:ring-1 focus:ring-indigo-900 text-sm leading-relaxed text-stone-900 dark:text-white bg-white dark:bg-stone-900 placeholder:text-stone-400 font-sans disabled:opacity-75"
                  />
                  {q.modelAnswer && isSubmitted && (
                    <div className="p-3 bg-stone-50 dark:bg-stone-900/60 rounded-lg border border-stone-200 dark:border-stone-800 text-xs">
                      <span className="font-bold text-stone-800 dark:text-stone-200">Model Answer: </span>
                      <span className="font-sans text-stone-900 dark:text-stone-100">{q.modelAnswer}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Inline Research Accordion for Study Mode */}
              {testMode === 'study-research' && isAnswered && !isSubmitted && (
                <div className="pt-2">
                  <button
                    onClick={() => handleOpenResearch(q)}
                    className="w-full p-2.5 rounded-lg bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80 text-xs font-bold flex items-center justify-center space-x-1.5 hover:bg-indigo-100 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>View In-Depth Grammar Rule & Distractor Analysis</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Section Navigation Footer */}
      <div className="flex items-center justify-between pt-4">
        <button
          onClick={() => setActiveSectionIndex((prev) => Math.max(0, prev - 1))}
          disabled={activeSectionIndex === 0}
          className="px-4 py-2 text-xs font-bold text-stone-700 dark:text-stone-300 bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl hover:bg-stone-50 dark:hover:bg-stone-700 disabled:opacity-40 cursor-pointer flex items-center space-x-1"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Previous Section</span>
        </button>

        {activeSectionIndex < exam.sections.length - 1 ? (
          <button
            onClick={() => setActiveSectionIndex((prev) => prev + 1)}
            className="px-4 py-2 text-xs font-bold text-white bg-stone-900 dark:bg-stone-100 dark:text-stone-900 hover:bg-stone-800 rounded-xl cursor-pointer flex items-center space-x-1"
          >
            <span>Next Section</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        ) : (
          submittedResult === null && (
            <button
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="px-5 py-2.5 text-xs font-bold text-white bg-indigo-900 hover:bg-indigo-800 rounded-xl cursor-pointer shadow-xs disabled:opacity-50 flex items-center space-x-1.5"
            >
              <span>{isSubmitting ? 'Evaluating via AI...' : 'Complete & Submit Exam'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )
        )}
      </div>

      {/* Slide-Over Question Research Drawer (blocked during active timed-exam) */}
      <ExamResearchDrawer
        question={researchTargetQuestion}
        track={currentTrack}
        level={exam.level}
        userSelectedOption={researchTargetQuestion ? mcqAnswers[researchTargetQuestion.id] : undefined}
        isOpen={isResearchDrawerOpen && (testMode === 'study-research' || submittedResult !== null)}
        onClose={() => setIsResearchDrawerOpen(false)}
      />

      {/* Zoomable Listening / Reading Illustration Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setZoomImageUrl(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full p-4 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-stone-700">
                Illustration Zoom
              </span>
              <button
                onClick={() => setZoomImageUrl(null)}
                className="p-1.5 rounded-lg hover:bg-stone-100 cursor-pointer"
                aria-label="Close zoom modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={zoomImageUrl}
              alt="Zoomed exam illustration"
              className="max-w-full max-h-[75vh] mx-auto object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </div>
  );
};
