import React, { useState, useEffect, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  JLPTLevel,
  NATTestLevel,
  ExamTrack,
  StudentProfile,
  SRSCard,
  ExamResult,
  MockExam,
  UserRole,
  QuestionBankItem,
  Batch,
  TeacherInterventionAlert,
  AuditLogEntry,
  MistakeNotebookEntry,
  StudyPlanItem,
} from './types';
import {
  loadProfile,
  saveProfile,
  loadSRSCards,
  saveSRSCards,
  loadExamResults,
  saveExamResults,
  saveUserRole,
  loadQuestionBank,
  saveQuestionBank,
  loadMistakeNotebook,
  saveMistakeNotebook,
  recordMistakesFromExam,
  loadBatches,
  saveBatches,
  loadInterventionAlerts,
  saveInterventionAlerts,
  loadAuditLogs,
  saveAuditLogs,
  logAuditEvent,
  loadStudyPlan,
  saveStudyPlan,
  loadCustomExams,
  saveCustomExams,
} from './utils/securityStorage';
import { initialSRSCards } from './data/srsCardsData';
import { mockExamsList } from './data/mockExamsData';
import { natTestExamsList } from './data/natTestExamsData';
import {
  initialQuestionBank,
  initialBatches,
  initialInterventionAlerts,
  initialAuditLogs,
  defaultWeeklyStudyPlan,
} from './data/questionBankData';

import { Navbar, NavTab } from './components/Navbar';
import { DashboardView } from './components/DashboardView';
import { SRSFlashcardView } from './components/SRSFlashcardView';
import { FujiLogo } from './components/FujiLogo';
import { MockExamView } from './components/MockExamView';
import { MockExamGeneratorView } from './components/MockExamGeneratorView';
import { DiagnosticReportView } from './components/DiagnosticReportView';
import { StudyDeckView } from './components/StudyDeckView';
import { KanaWritingStudio } from './components/KanaWritingStudio';
import { ExamHubExtras } from './components/ExamHubExtras';
import { ResourceLibraryView } from './components/ResourceLibraryView';
import { CashfreeModal } from './components/CashfreeModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { AdminPortalView } from './components/AdminPortalView';
import { FujiIntelligenceCentre } from './components/FujiIntelligenceCentre';
import { TeacherPortalView } from './components/TeacherPortalView';
import { MistakeNotebookView } from './components/MistakeNotebookView';
import { RevisionPlannerView } from './components/RevisionPlannerView';
import { SpeakingAndDrillsHub } from './components/SpeakingAndDrillsHub';
import { CareerAndGlobalHub } from './components/CareerAndGlobalHub';
import {
  CurrencyCode,
  detectDefaultCurrency,
  savePreferredCurrency,
} from './utils/currency';
import {
  GoogleUser,
  getAuthMe,
  getCloudStatus,
  loadFromCloudflare,
  logoutSession,
  saveToCloudflare,
} from './utils/cloudSync';
import { SyncState } from './components/GoogleSignInButton';

import { Sparkles, Clock, BookOpen, CheckCircle2, AlertCircle } from 'lucide-react';

export default function App() {
  const [profile, setProfile] = useState<StudentProfile>(() => loadProfile());
  const [cards, setCards] = useState<SRSCard[]>(() => {
    const saved = loadSRSCards();
    return saved && saved.length > 0 ? saved : initialSRSCards;
  });
  const [results, setResults] = useState<ExamResult[]>(() => loadExamResults());

  // Role management: Always default to 'student'; elevated roles ('teacher', 'admin')
  // are granted exclusively by verified server auth (/api/auth/me or /api/auth/google).
  const [userRole, setUserRole] = useState<UserRole>('student');

  // LMS Enterprise State
  const [questionBank, setQuestionBank] = useState<QuestionBankItem[]>(() =>
    loadQuestionBank(initialQuestionBank)
  );
  const [mistakes, setMistakes] = useState<MistakeNotebookEntry[]>(() => loadMistakeNotebook());
  const [batches, setBatches] = useState<Batch[]>(() => loadBatches(initialBatches));
  const [alerts, setAlerts] = useState<TeacherInterventionAlert[]>(() =>
    loadInterventionAlerts(initialInterventionAlerts)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() => loadAuditLogs(initialAuditLogs));
  const [studyPlan, setStudyPlan] = useState<StudyPlanItem[]>(() =>
    loadStudyPlan(defaultWeeklyStudyPlan)
  );
  const [customExams, setCustomExams] = useState<MockExam[]>(() => loadCustomExams());

  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [selectedLevel, setSelectedLevel] = useState<JLPTLevel>(profile.targetLevel || 'N5');

  // Exam Hub Track State: 'jlpt' vs 'nat_test'
  const [examHubTrack, setExamHubTrack] = useState<ExamTrack>('jlpt');
  const [selectedNatLevel, setSelectedNatLevel] = useState<NATTestLevel>('5Q');
  const [showExamGenerator, setShowExamGenerator] = useState<boolean>(false);
  const [showAllExamLevels, setShowAllExamLevels] = useState<boolean>(true);

  // Entitled teacher-approved research questions for Pro/Premium students (Free stays fixed template)
  const [entitledResearchExams, setEntitledResearchExams] = useState<MockExam[]>([]);

  useEffect(() => {
    const tier = profile.isSubscribed
      ? profile.subscriptionPlan === 'lifetime'
        ? 'premium'
        : 'pro'
      : 'free';

    if (tier === 'free') {
      setEntitledResearchExams([]);
      return;
    }

    fetch(`/api/intelligence/student/entitled-questions?tier=${tier}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
          setEntitledResearchExams([]);
          return;
        }
        const byLevel = new Map<string, any[]>();
        for (const q of data.questions) {
          const lvl = q.jlptLevel || 'N5';
          if (!byLevel.has(lvl)) byLevel.set(lvl, []);
          byLevel.get(lvl)!.push(q);
        }
        const built: MockExam[] = Array.from(byLevel.entries()).map(([lvl, qs]) => ({
          id: `research-published-${lvl.toLowerCase()}`,
          track: lvl.endsWith('Q') ? 'nat_test' : 'jlpt',
          level: lvl as JLPTLevel | NATTestLevel,
          title: `Fuji Intelligence ${lvl} Verified Practice Set (${tier.toUpperCase()})`,
          subtitle: `${qs.length} Teacher-Approved Original Questions from Autonomous JLPT Research Engine`,
          yearReference: `Published ${new Date().getFullYear()}`,
          durationMinutes: Math.max(15, qs.length * 3),
          totalPoints: qs.length * 5,
          passingScore: Math.ceil(qs.length * 5 * 0.6),
          sectionalCutoffRule: 'Must score >= 50% in section',
          sections: [
            {
              id: `sec-research-${lvl.toLowerCase()}`,
              title: 'Teacher-Verified Research Questions',
              japaneseTitle: '認定オリジナル問題',
              description: 'Original questions generated, 13-point validated, and approved by Fuji Japanese Academy faculty.',
              maxPoints: qs.length * 5,
              passingScore: Math.ceil(qs.length * 5 * 0.5),
              minPassPercentage: 50,
              questions: qs.map((q) => ({
                id: q.id,
                type: 'mcq',
                track: q.track || 'jlpt',
                level: q.jlptLevel,
                mondaiLabel: q.mondaiLabel,
                prompt: q.prompt,
                promptFurigana: q.promptFurigana,
                readingPassage: q.readingPassage,
                listeningScript: q.listeningScript,
                audioText: q.audioText,
                options: q.options,
                correctIndex: q.correctIndex,
                explanation: q.explanation,
                points: 5,
                category: q.category || 'grammar-structure',
                researchData: q.researchData,
              })),
            },
          ],
        }));
        setEntitledResearchExams(built);
      })
      .catch(() => {});
  }, [profile.isSubscribed, profile.subscriptionPlan]);

  // Combined master exam list including built custom exams and Pro/Premium teacher-approved research sets
  const allExamsList: MockExam[] = useMemo(() => {
    return [...entitledResearchExams, ...customExams, ...mockExamsList, ...natTestExamsList];
  }, [entitledResearchExams, customExams]);

  // Exam taking state
  const [activeExam, setActiveExam] = useState<MockExam | null>(null);
  const [selectedDiagnosticResult, setSelectedDiagnosticResult] = useState<ExamResult | null>(null);

  // Cashfree Modal & Global Currency
  const [isCashfreeOpen, setIsCashfreeOpen] = useState<boolean>(false);
  const [currency, setCurrency] = useState<CurrencyCode>(() => detectDefaultCurrency());

  // Google Auth & Cloudflare Storage Sync
  const [syncState, setSyncState] = useState<SyncState>('idle');
  const [cloudflareConfigured, setCloudflareConfigured] = useState<boolean>(false);

  useEffect(() => {
    getCloudStatus().then((status) => {
      setCloudflareConfigured(status.cloudflareConfigured);
    });
    getAuthMe().then((me) => {
      if (me.authenticated && me.user) {
        const verifiedUser = me.user;
        const verifiedRole: UserRole =
          verifiedUser.role === 'admin' || verifiedUser.role === 'teacher'
            ? verifiedUser.role
            : 'student';
        setUserRole(verifiedRole);
        setProfile((prev) => ({
          ...prev,
          name: verifiedUser.name || prev.name,
          email: verifiedUser.email || prev.email,
          avatarUrl: verifiedUser.avatarUrl || prev.avatarUrl,
          googleSub: verifiedUser.userId,
          authProvider: 'google',
          targetLevel: verifiedUser.targetLevel || prev.targetLevel,
          examDate: verifiedUser.examDate ?? prev.examDate,
          reminderOptIn: verifiedUser.reminderOptIn ?? prev.reminderOptIn ?? false,
          reminderTime: verifiedUser.reminderTime || prev.reminderTime || '09:00',
          isSubscribed: verifiedUser.isSubscribed ?? prev.isSubscribed,
          subscriptionPlan: verifiedUser.subscriptionPlan ?? prev.subscriptionPlan,
          subscriptionExpiryDate: verifiedUser.subscriptionExpiryDate ?? prev.subscriptionExpiryDate,
        }));
        if (verifiedRole === 'admin') setCurrentTab('admin-portal');
        else if (verifiedRole === 'teacher') setCurrentTab('teacher-portal');
      } else {
        setUserRole('student');
      }
    });
  }, []);

  const handleGoogleSignIn = async (user: GoogleUser) => {
    const verifiedRole: UserRole =
      user.role === 'admin' || user.role === 'teacher' ? user.role : 'student';
    setUserRole(verifiedRole);
    if (verifiedRole === 'admin') setCurrentTab('admin-portal');
    else if (verifiedRole === 'teacher') setCurrentTab('teacher-portal');

    const updatedProfile: StudentProfile = {
      ...profile,
      name: user.name || profile.name,
      email: user.email || profile.email,
      avatarUrl: user.picture,
      googleSub: user.sub,
      authProvider: 'google',
      targetLevel: user.targetLevel || profile.targetLevel,
      examDate: user.examDate ?? profile.examDate,
      reminderOptIn: user.reminderOptIn ?? profile.reminderOptIn ?? false,
      reminderTime: user.reminderTime || profile.reminderTime || '09:00',
    };
    setProfile(updatedProfile);

    setSyncState('syncing');
    const cloudData = await loadFromCloudflare(user.sub);
    if (cloudData.configured) {
      setCloudflareConfigured(true);
    }
    if (cloudData.found && cloudData.data) {
      const data = cloudData.data;
      if (data.profile) {
        setProfile({
          ...data.profile,
          name: user.name || data.profile.name,
          email: user.email || data.profile.email,
          avatarUrl: user.picture || data.profile.avatarUrl,
          googleSub: user.sub,
          authProvider: 'google',
          examDate: user.examDate ?? data.profile.examDate,
          reminderOptIn: user.reminderOptIn ?? data.profile.reminderOptIn ?? false,
          reminderTime: user.reminderTime || data.profile.reminderTime || '09:00',
        });
      }
      if (Array.isArray(data.cards) && data.cards.length > 0) setCards(data.cards);
      if (Array.isArray(data.results)) setResults(data.results);
      if (Array.isArray(data.mistakes)) setMistakes(data.mistakes);
      if (Array.isArray(data.studyPlan)) setStudyPlan(data.studyPlan);
      if (Array.isArray(data.customExams)) setCustomExams(data.customExams);
      setSyncState('synced');
    } else if (cloudData.configured) {
      const pushed = await saveToCloudflare(user.sub, {
        profile: updatedProfile,
        cards,
        results,
        mistakes,
        studyPlan,
        customExams,
        updatedAt: new Date().toISOString(),
      });
      setSyncState(pushed.synced ? 'synced' : 'offline');
    } else {
      setSyncState('offline');
    }
  };

  const handleSignOut = () => {
    void logoutSession();
    setUserRole('student');
    setCurrentTab('dashboard');
    setProfile((prev) => ({
      ...prev,
      googleSub: undefined,
      avatarUrl: undefined,
      authProvider: 'guest',
    }));
    setSyncState('idle');
  };

  const handleSelectCurrency = (next: CurrencyCode) => {
    setCurrency(next);
    savePreferredCurrency(next);
  };

  // Study Deck Sub-View state (Grammar, Vocab, Kanji, Animation, Trace, Strategy)
  const [studySubView, setStudySubView] = useState<
    'grammar' | 'vocab' | 'kanji' | 'animation' | 'trace' | 'strategy'
  >('grammar');
  const [studyKanjiTarget, setStudyKanjiTarget] = useState<string | undefined>(undefined);

  const handleOpenKanjiTrace = (kanji?: string) => {
    setStudySubView('trace');
    setStudyKanjiTarget(kanji);
    setCurrentTab('study');
    setActiveExam(null);
    setSelectedDiagnosticResult(null);
  };

  const handleOpenKanjiAnimation = (kanji?: string) => {
    setStudySubView('animation');
    setStudyKanjiTarget(kanji);
    setCurrentTab('study');
    setActiveExam(null);
    setSelectedDiagnosticResult(null);
  };

  // Cards due for current level
  const dueCardsCount = cards.filter(
    (c) => c.level === selectedLevel && (new Date(c.dueDate) <= new Date() || c.state === 'new')
  ).length;

  // Synchronize state changes to encrypted/local storage
  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    saveSRSCards(cards);
  }, [cards]);

  useEffect(() => {
    saveExamResults(results);
  }, [results]);

  useEffect(() => {
    saveUserRole(userRole);
  }, [userRole]);

  useEffect(() => {
    saveQuestionBank(questionBank);
  }, [questionBank]);

  useEffect(() => {
    saveMistakeNotebook(mistakes);
  }, [mistakes]);

  useEffect(() => {
    saveBatches(batches);
  }, [batches]);

  useEffect(() => {
    saveInterventionAlerts(alerts);
  }, [alerts]);

  useEffect(() => {
    saveAuditLogs(auditLogs);
  }, [auditLogs]);

  useEffect(() => {
    saveStudyPlan(studyPlan);
  }, [studyPlan]);

  useEffect(() => {
    saveCustomExams(customExams);
  }, [customExams]);

  // Debounced auto-sync to Cloudflare KV when signed in with Google
  useEffect(() => {
    if (profile.authProvider !== 'google' || !profile.googleSub || !cloudflareConfigured) {
      return;
    }
    const userId = profile.googleSub;
    const timer = setTimeout(async () => {
      setSyncState('syncing');
      const res = await saveToCloudflare(userId, {
        profile,
        cards,
        results,
        mistakes,
        studyPlan,
        customExams,
        updatedAt: new Date().toISOString(),
      });
      setSyncState(res.synced ? 'synced' : 'offline');
    }, 1500);

    return () => clearTimeout(timer);
  }, [profile, cards, results, mistakes, studyPlan, customExams, cloudflareConfigured]);

  // Handle Level Change
  const handleSelectLevel = (level: JLPTLevel) => {
    setSelectedLevel(level);
    setProfile((prev) => ({ ...prev, targetLevel: level }));
  };

  // Handle Card Update from SRS
  const handleUpdateCard = (updatedCard: SRSCard) => {
    setCards((prev) => prev.map((c) => (c.id === updatedCard.id ? updatedCard : c)));
  };

  // Record Study Activity
  const handleRecordStudyActivity = () => {
    const todayStr = new Date().toISOString().split('T')[0];
    setProfile((prev) => {
      const isNewDay = prev.lastStudyDate !== todayStr;
      const newStreak = isNewDay ? prev.currentStreak + 1 : prev.currentStreak;
      const newLongest = Math.max(prev.longestStreak, newStreak);
      const existingHistory = prev.studyHistory || [];
      const todayIndex = existingHistory.findIndex((h) => h.date === todayStr);
      const updatedHistory =
        todayIndex >= 0
          ? existingHistory.map((h, idx) =>
              idx === todayIndex
                ? {
                    ...h,
                    reviewsCount: h.reviewsCount + 1,
                    xpGained: h.xpGained + 15,
                    minutesStudied: (h.minutesStudied ?? prev.minutesStudiedToday ?? 0) + 1,
                  }
                : h
            )
          : [
              {
                date: todayStr,
                reviewsCount: 1,
                mockExamsCompleted: 0,
                xpGained: 15,
                minutesStudied: 1,
              },
              ...existingHistory.slice(0, 14),
            ];

      return {
        ...prev,
        currentStreak: newStreak,
        longestStreak: newLongest,
        lastStudyDate: todayStr,
        totalXp: prev.totalXp + 15,
        cardsReviewedToday: isNewDay ? 1 : prev.cardsReviewedToday + 1,
        minutesStudiedToday: (isNewDay ? 0 : prev.minutesStudiedToday || 0) + 1,
        studyHistory: updatedHistory,
      };
    });
  };

  // Start Exam
  const handleStartExam = (exam?: MockExam) => {
    const targetExam =
      exam ||
      allExamsList.find(
        (e) =>
          (e.track || 'jlpt') === examHubTrack &&
          e.level === (examHubTrack === 'nat_test' ? selectedNatLevel : selectedLevel)
      ) ||
      allExamsList[0];
    setActiveExam(targetExam);
    setSelectedDiagnosticResult(null);
  };

  // Submit Exam & Auto-Record Mistakes in Notebook
  const handleSubmitExam = (result: ExamResult) => {
    setResults((prev) => [result, ...prev]);
    setSelectedDiagnosticResult(result);

    // Auto-record missed questions into Mistake Notebook & Exam-to-Learning Intelligence Engine
    if (activeExam) {
      const updatedMistakes = recordMistakesFromExam(result, activeExam);
      setMistakes(updatedMistakes);

      const incorrectQuestions = activeExam.sections
        .flatMap((s) => s.questions)
        .filter((q) => q.type === 'mcq' && result.userMcqAnswers[q.id] !== q.correctIndex)
        .map((q) => ({ id: q.id, category: q.category, prompt: q.prompt }));

      const tier = profile.isSubscribed
        ? profile.subscriptionPlan === 'lifetime'
          ? 'premium'
          : 'pro'
        : 'free';

      fetch('/api/intelligence/exam-to-learning', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          examId: activeExam.id,
          jlptLevel: activeExam.level,
          tier,
          incorrectQuestions,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((res) => {
          const recs = res?.progress?.recommendedSrsCards;
          if (Array.isArray(recs) && recs.length > 0) {
            setCards((prev) => {
              const existingTerms = new Set(prev.map((c) => c.term));
              const additions: SRSCard[] = recs
                .filter((rc: any) => rc.term && !existingTerms.has(rc.term))
                .map((rc: any, idx: number) => ({
                  id: `srs-rec-${Date.now()}-${idx}`,
                  level: (activeExam.level.endsWith('Q') ? 'N5' : activeExam.level) as JLPTLevel,
                  category: rc.category === 'grammar' ? 'grammar' : 'vocabulary',
                  term: rc.term,
                  reading: rc.reading || rc.term,
                  romaji: '',
                  meaning: rc.meaning || 'Recommended from exam weakness analysis',
                  pitchAccent: '[0]',
                  partOfSpeech: rc.category || 'vocabulary',
                  exampleJp: '',
                  exampleFurigana: '',
                  exampleEn: '',
                  interval: 1,
                  repetition: 0,
                  easeFactor: 2.5,
                  dueDate: new Date().toISOString(),
                  lastReviewed: null,
                  state: 'new',
                }));
              return additions.length > 0 ? [...additions, ...prev] : prev;
            });
          }
        })
        .catch(() => {});
    }

    setActiveExam(null);

    // Reward XP and merge into today's studyHistory
    const todayStr = new Date().toISOString().split('T')[0];
    const earnedXp = Math.round(result.score * 1.5) + 100;
    const examMinutes = Math.max(1, Math.round((result.timeSpentSeconds || 60) / 60));

    setProfile((prev) => {
      const existingHistory = prev.studyHistory || [];
      const todayIndex = existingHistory.findIndex((h) => h.date === todayStr);
      const updatedHistory =
        todayIndex >= 0
          ? existingHistory.map((h, idx) =>
              idx === todayIndex
                ? {
                    ...h,
                    reviewsCount: prev.cardsReviewedToday,
                    mockExamsCompleted: h.mockExamsCompleted + 1,
                    xpGained: h.xpGained + earnedXp,
                    minutesStudied: (h.minutesStudied ?? prev.minutesStudiedToday ?? 0) + examMinutes,
                  }
                : h
            )
          : [
              {
                date: todayStr,
                reviewsCount: prev.cardsReviewedToday,
                mockExamsCompleted: 1,
                xpGained: earnedXp,
                minutesStudied: (prev.minutesStudiedToday || 0) + examMinutes,
              },
              ...existingHistory.slice(0, 14),
            ];

      return {
        ...prev,
        lastStudyDate: todayStr,
        totalXp: prev.totalXp + earnedXp,
        minutesStudiedToday: (prev.minutesStudiedToday || 0) + examMinutes,
        studyHistory: updatedHistory,
      };
    });
  };

  // Add audit log helper
  const handleAddAuditLog = (entry: AuditLogEntry) => {
    setAuditLogs((prev) => [entry, ...prev].slice(0, 100));
    logAuditEvent(entry);
  };

  // Add built exam
  const handleCreateCustomExam = (newExam: MockExam) => {
    setCustomExams((prev) => [newExam, ...prev]);
  };

  // Update Subscription via verified Cashfree response
  const handleUpdateSubscription = (plan: 'monthly' | 'annual' | 'lifetime', customLink?: string) => {
    const expiryDate =
      plan === 'lifetime'
        ? undefined
        : new Date(
            Date.now() + (plan === 'monthly' ? 30 : 365) * 24 * 60 * 60 * 1000
          ).toISOString();

    setProfile((prev) => ({
      ...prev,
      isSubscribed: true,
      subscriptionPlan: plan,
      customCashfreeLink: customLink || prev.customCashfreeLink,
      subscriptionExpiryDate: expiryDate,
    }));
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-stone-900 font-sans antialiased selection:bg-indigo-100 selection:text-indigo-900 flex flex-col">
      {/* Top Bar Navigation with Role Switcher */}
      <Navbar
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (tab === 'billing') {
            setIsCashfreeOpen(true);
          } else {
            setCurrentTab(tab);
            setActiveExam(null);
            setSelectedDiagnosticResult(null);
          }
        }}
        selectedLevel={selectedLevel}
        onSelectLevel={handleSelectLevel}
        profile={profile}
        onOpenCashfree={() => setIsCashfreeOpen(true)}
        userRole={userRole}
        onSelectRole={(role) => {
          // Only allow stepping down to student view on the client; elevated roles require server auth
          if (role === 'student') {
            setUserRole('student');
            saveUserRole('student');
            setActiveExam(null);
            setSelectedDiagnosticResult(null);
            setCurrentTab('dashboard');
          }
        }}
        mistakesCount={mistakes.filter((m) => !m.mastered).length}
        currency={currency}
        onSelectCurrency={handleSelectCurrency}
        syncState={syncState}
        cloudflareConfigured={cloudflareConfigured}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
      />

      {/* Main App Container with subtle ambient prism backdrop & animated view transitions */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-24 md:pb-8 bg-[radial-gradient(ellipse_at_top_right,_rgba(56,189,248,0.06),transparent_50%),radial-gradient(ellipse_at_bottom_left,_rgba(244,63,94,0.04),transparent_50%)]">
        <AnimatePresence mode="wait">
          <motion.div
            key={
              activeExam
                ? `exam-${activeExam.id}`
                : selectedDiagnosticResult
                ? `diag-${selectedDiagnosticResult.examId}`
                : `tab-${currentTab}`
            }
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
        {/* View 1: Active Mock Exam Taking Mode */}
        {activeExam ? (
          <MockExamView
            exam={activeExam}
            allExamsList={allExamsList}
            profile={profile}
            onSelectExam={(ex) => setActiveExam(ex)}
            onSubmitExam={handleSubmitExam}
            onCancel={() => setActiveExam(null)}
          />
        ) : selectedDiagnosticResult ? (
          /* View 2: Detailed AI Diagnostic Report */
          <DiagnosticReportView
            result={selectedDiagnosticResult}
            exam={allExamsList.find((e) => e.id === selectedDiagnosticResult.examId)}
            onBackToDashboard={() => setSelectedDiagnosticResult(null)}
            onRetakeExam={() => {
              const examToRetake = allExamsList.find((e) => e.id === selectedDiagnosticResult.examId);
              if (examToRetake) handleStartExam(examToRetake);
            }}
            onOpenSRS={() => {
              setSelectedDiagnosticResult(null);
              setCurrentTab('srs');
            }}
          />
        ) : (
          /* View 3: Strictly Separated Role Portals (Student / Teacher / Super Admin) */
          <>
            {userRole === 'student' && (
              <>
                {/* Student Dashboard */}
                {currentTab === 'dashboard' && (
              <DashboardView
                profile={profile}
                cards={cards}
                results={results}
                selectedLevel={selectedLevel}
                onSelectLevel={handleSelectLevel}
                onStartSRS={() => setCurrentTab('srs')}
                onStartExam={() => handleStartExam()}
                onViewDiagnostic={(res) => setSelectedDiagnosticResult(res)}
                onOpenCashfree={() => setIsCashfreeOpen(true)}
                onUpdateProfile={(updated) => setProfile(updated)}
                onOpenKanjiTrace={handleOpenKanjiTrace}
                onOpenKanjiAnimation={handleOpenKanjiAnimation}
              />
            )}

            {/* SRS Flashcards */}
            {currentTab === 'srs' && (
              <SRSFlashcardView
                cards={cards}
                selectedLevel={selectedLevel}
                onUpdateCard={handleUpdateCard}
                onRecordStudyActivity={handleRecordStudyActivity}
                onBackToDashboard={() => setCurrentTab('dashboard')}
              />
            )}

            {/* JLPT & NAT-TEST Comprehensive Mock Exam & Research Hub */}
            {currentTab === 'mock-exams' && (
              <div className="space-y-6 pb-16">
                {/* Header & Dual Track Switcher Banner */}
                <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-8 shadow-xs space-y-6">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-stone-500 font-medium">
                        <span>Official Examination Hub</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-bold text-red-600">Dual Track JLPT & NAT-TEST</span>
                        <span aria-hidden="true">·</span>
                        <span>Sectional Cutoff Grading & AI Research</span>
                      </div>
                      <h1 className="text-2xl sm:text-3xl font-black text-stone-900 tracking-tight">
                        Japanese Proficiency Mock Examination Center
                      </h1>
                      <p className="text-xs sm:text-sm text-stone-600 max-w-2xl">
                        Replicate official exam pressure with timed sections and OMR bubble palettes, generate custom N5–N1 mock tests from previous JLPT archives, or research grammar rules and study materials.
                      </p>
                    </div>

                    {/* Dual Track + Generator Studio Switcher */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
                      <div className="flex bg-stone-100 p-1.5 rounded-xl border border-stone-200">
                        <button
                          onClick={() => {
                            setShowExamGenerator(false);
                            setExamHubTrack('jlpt');
                          }}
                          className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                            !showExamGenerator && examHubTrack === 'jlpt'
                              ? 'bg-indigo-900 text-white shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          <span>🇯🇵 JLPT Track</span>
                          <span className="text-[10px] opacity-80">(N5–N1)</span>
                        </button>
                        <button
                          onClick={() => {
                            setShowExamGenerator(false);
                            setExamHubTrack('nat_test');
                          }}
                          className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-all flex items-center space-x-1.5 cursor-pointer ${
                            !showExamGenerator && examHubTrack === 'nat_test'
                              ? 'bg-rose-900 text-white shadow-xs'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          <span>🌸 NAT-TEST Track</span>
                          <span className="text-[10px] opacity-80">(5Q–1Q)</span>
                        </button>
                      </div>

                      <button
                        onClick={() => {
                          setExamHubTrack('jlpt');
                          setShowExamGenerator((prev) => !prev);
                        }}
                        className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer border ${
                          showExamGenerator
                            ? 'bg-stone-900 text-white border-stone-900 shadow-xs'
                            : 'bg-indigo-50 text-indigo-950 border-indigo-200 hover:bg-indigo-100'
                        }`}
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{showExamGenerator ? 'Back to Exam Catalog' : 'Generate JLPT Mock Exam'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Level Switcher Bar according to track (shown in catalog browse mode) */}
                  {!showExamGenerator && (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-stone-100">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-stone-400">
                          Level Filter:
                        </span>
                        <button
                          onClick={() => setShowAllExamLevels((prev) => !prev)}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            showAllExamLevels
                              ? 'bg-stone-800 text-white border-stone-800'
                              : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-100'
                          }`}
                        >
                          All Levels
                        </button>
                        {examHubTrack === 'jlpt' ? (
                          <div className="flex items-center gap-1.5">
                            {(['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTLevel[]).map((lvl) => (
                              <button
                                key={lvl}
                                onClick={() => {
                                  setSelectedLevel(lvl);
                                  setShowAllExamLevels(false);
                                }}
                                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                                  !showAllExamLevels && selectedLevel === lvl
                                    ? 'bg-stone-900 text-white shadow-xs'
                                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                                }`}
                              >
                                {lvl}
                              </button>
                            ))}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            {(['5Q', '4Q', '3Q', '2Q', '1Q'] as NATTestLevel[]).map((lvl) => (
                              <button
                                key={lvl}
                                onClick={() => {
                                  setSelectedNatLevel(lvl);
                                  setShowAllExamLevels(false);
                                }}
                                className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                                  !showAllExamLevels && selectedNatLevel === lvl
                                    ? 'bg-rose-600 text-white shadow-xs'
                                    : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                                }`}
                              >
                                {lvl}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Official Scoring Benchmark Rule Callout */}
                      <div className="text-[11px] text-stone-500 bg-stone-50 px-3 py-1.5 rounded-lg border border-stone-200/80">
                        {examHubTrack === 'nat_test' ? (
                          <span>
                            <strong>NAT-TEST Scoring:</strong> Must achieve ≥ 25% in each of the 3 sections + ≥ 60% (or 70% for 1Q/2Q) overall.
                          </span>
                        ) : (
                          <span>
                            <strong>JLPT Scoring:</strong> Must clear individual section minimums (≥ 19/60 pts) + total score threshold.
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Generator Studio OR Filtered Exams List */}
                {showExamGenerator ? (
                  <MockExamGeneratorView
                    selectedLevel={selectedLevel}
                    onSelectLevel={handleSelectLevel}
                    questionBank={questionBank}
                    onCreateExam={(newExam) => {
                      handleCreateCustomExam(newExam);
                      handleAddAuditLog({
                        id: `log-${Date.now()}`,
                        timestamp: new Date().toISOString(),
                        actor: profile.name,
                        role: userRole,
                        action: `Generated JLPT ${newExam.level} Mock Exam`,
                        details: `Built "${newExam.title}" (${newExam.sections.reduce(
                          (acc, s) => acc + s.questions.length,
                          0
                        )} mixed questions)`,
                        status: 'success',
                      });
                    }}
                    onStartExam={(ex) => handleStartExam(ex)}
                    onOpenStudyMaterials={(lvl) => {
                      handleSelectLevel(lvl);
                      setStudySubView('grammar');
                      setCurrentTab('study');
                    }}
                  />
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {allExamsList
                      .filter((e) => {
                        const matchesTrack =
                          examHubTrack === 'nat_test'
                            ? e.track === 'nat_test'
                            : (e.track || 'jlpt') === 'jlpt';
                        if (!matchesTrack) return false;
                        if (showAllExamLevels) return true;
                        return examHubTrack === 'nat_test'
                          ? e.level === selectedNatLevel
                          : e.level === selectedLevel;
                      })
                      .map((examItem) => {
                        const examResults = results.filter((r) => r.examId === examItem.id);
                        const latest = examResults[0];
                        const isGenerated = examItem.id.startsWith('exam-gen-');

                        return (
                          <div
                            key={examItem.id}
                            className="bg-white rounded-2xl border border-stone-200 p-6 shadow-xs hover:border-stone-300 transition-all flex flex-col justify-between space-y-5"
                          >
                            <div className="space-y-3">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`font-bold px-2.5 py-1 rounded-md text-[11px] ${
                                      examItem.track === 'nat_test'
                                        ? 'bg-rose-50 text-rose-800 border border-rose-200'
                                        : 'bg-indigo-50 text-indigo-800 border border-indigo-200'
                                    }`}
                                  >
                                    {examItem.track === 'nat_test' ? 'NAT-TEST' : 'JLPT'} {examItem.level}
                                  </span>
                                  {isGenerated && (
                                    <span className="font-bold px-2 py-1 rounded-md text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200">
                                      Custom Generated
                                    </span>
                                  )}
                                </div>
                                <span className="text-stone-400 font-mono text-[11px] truncate">
                                  {examItem.yearReference}
                                </span>
                              </div>

                              <div>
                                <h3 className="text-lg font-bold text-stone-900 tracking-tight">
                                  {examItem.title}
                                </h3>
                                <p className="text-xs text-stone-500 mt-0.5">
                                  {examItem.equivalentLevelLabel}
                                </p>
                              </div>

                              <p className="text-xs text-stone-600 leading-relaxed">
                                {examItem.subtitle}
                              </p>

                              <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 pt-2 font-mono tabular-nums">
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  {examItem.durationMinutes} mins
                                </span>
                                <span>•</span>
                                <span>{examItem.totalPoints} points</span>
                                <span>•</span>
                                <span>Pass: {examItem.passingScore} pts</span>
                              </div>

                              {/* Section breakdown chips */}
                              <div className="pt-1 flex flex-wrap gap-1.5">
                                {examItem.sections.map((sec, idx) => (
                                  <span
                                    key={idx}
                                    className="text-[10px] font-medium px-2 py-0.5 rounded bg-stone-100 text-stone-600"
                                  >
                                    {sec.japaneseTitle}
                                  </span>
                                ))}
                              </div>

                              {latest && (
                                <div className="text-xs bg-stone-50 p-3 rounded-xl border border-stone-200 flex justify-between items-center">
                                  <span className="text-stone-600">Latest Performance:</span>
                                  <div className="flex items-center space-x-2">
                                    <span
                                      className={`font-bold font-mono tabular-nums ${
                                        latest.passedFinal ? 'text-emerald-700' : 'text-amber-700'
                                      }`}
                                    >
                                      {latest.percentage}% ({latest.passedFinal ? '合格 Passed' : '不合格 Needs Review'})
                                    </span>
                                    {latest.passedSectionalCutoff === false && (
                                      <span className="text-[10px] font-semibold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded">
                                        Cutoff Missed
                                      </span>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>

                            <div className="flex gap-2.5 pt-2">
                              <button
                                onClick={() => handleStartExam(examItem)}
                                className="flex-1 py-2.5 text-xs font-bold text-white bg-indigo-900 hover:bg-indigo-800 rounded-xl transition-colors cursor-pointer text-center shadow-xs"
                              >
                                Start Exam (Timed / Research)
                              </button>
                              {latest && (
                                <button
                                  onClick={() => setSelectedDiagnosticResult(latest)}
                                  className="px-3.5 py-2.5 text-xs font-bold text-stone-700 bg-stone-100 hover:bg-stone-200 border border-stone-200 rounded-xl transition-colors cursor-pointer"
                                >
                                  View AI Report
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}

                {!showExamGenerator && (
                  <ExamHubExtras
                    allExamsList={allExamsList}
                    results={results}
                    onStartQuickBaseline={(quickEx) => handleStartExam(quickEx)}
                  />
                )}
              </div>
            )}

            {/* Speaking, Shadowing & Fluency Lab */}
            {currentTab === 'speaking-lab' && (
              <SpeakingAndDrillsHub cards={cards} level={selectedLevel} />
            )}

            {/* IT Career Readiness & Global Academy */}
            {currentTab === 'career-hub' && (
              <CareerAndGlobalHub batches={batches} currency={currency} />
            )}

            {/* Mistake Notebook View */}
            {currentTab === 'mistakes' && (
              <MistakeNotebookView
                mistakes={mistakes}
                onUpdateMistakes={(updated) => setMistakes(updated)}
              />
            )}

            {/* Smart Spaced Revision Planner View */}
            {currentTab === 'planner' && (
              <RevisionPlannerView
                studyPlan={studyPlan}
                onUpdateStudyPlan={(updated) => setStudyPlan(updated)}
                cards={cards}
                mistakes={mistakes}
                profile={profile}
                selectedLevel={selectedLevel}
                onStartExam={() => handleStartExam()}
                onStartSRS={() => setCurrentTab('srs')}
              />
            )}

            {/* Study Deck View */}
            {currentTab === 'study' && (
              <StudyDeckView
                selectedLevel={selectedLevel}
                onSelectLevel={handleSelectLevel}
                onStartSRS={() => setCurrentTab('srs')}
                onStartExam={() => handleStartExam()}
                onOpenGenerator={() => {
                  setExamHubTrack('jlpt');
                  setShowExamGenerator(true);
                  setCurrentTab('mock-exams');
                }}
                initialSubView={studySubView}
                initialKanji={studyKanjiTarget}
              />
            )}

            {/* Kana Writing Studio */}
            {currentTab === 'kana-writing' && <KanaWritingStudio />}

            {/* Downloadable Resource Hub */}
            {currentTab === 'resources' && (
              <ResourceLibraryView selectedLevel={selectedLevel} />
            )}
              </>
            )}

            {/* Super Admin Portal / FUJI INTELLIGENCE CENTRE (strictly isolated to admin role) */}
            {userRole === 'admin' &&
              (currentTab === 'intelligence-centre' ? (
                <FujiIntelligenceCentre />
              ) : (
                <AdminPortalView
                  questionBank={questionBank}
                  onUpdateQuestionBank={(updated) => setQuestionBank(updated)}
                  batches={batches}
                  onUpdateBatches={(updated) => setBatches(updated)}
                  auditLogs={auditLogs}
                  onAddAuditLog={handleAddAuditLog}
                  allExamsList={allExamsList}
                  onCreateExam={handleCreateCustomExam}
                />
              ))}

            {/* Teacher & Faculty Portal (strictly isolated to teacher role) */}
            {userRole === 'teacher' && (
              <TeacherPortalView
                batches={batches}
                onUpdateBatches={(updated) => setBatches(updated)}
                alerts={alerts}
                onUpdateAlerts={(updated) => setAlerts(updated)}
                questionBank={questionBank}
                onUpdateQuestionBank={(updated) => setQuestionBank(updated)}
                onAddAuditLog={handleAddAuditLog}
              />
            )}
          </>
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Cashfree Payment & 14-Day Free Trial Modal */}
      <CashfreeModal
        isOpen={isCashfreeOpen}
        onClose={() => setIsCashfreeOpen(false)}
        profile={profile}
        currency={currency}
        onUpdateSubscription={handleUpdateSubscription}
      />

      {/* Minimalist Japanese Editorial Footer */}
      <footer className="mt-auto border-t border-stone-200 bg-white py-6 pb-20 md:pb-6 text-xs text-stone-500">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <FujiLogo className="w-5 h-5 shrink-0" />
            <span className="font-semibold text-stone-900">Fuji Japanese Academy</span>
            <span aria-hidden="true">·</span>
            <span>JLPT & NAT-TEST Official Examination Simulator & Central Question Bank</span>
          </div>
          <div className="flex items-center gap-4 text-stone-400">
            <span>Fuji AI Study Engine</span>
            <span>·</span>
            <span>SM-2 Spaced Retention</span>
            <span>·</span>
            <span>© 2026 Fuji Japanese Academy</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation (Student Portal only) */}
      {userRole === 'student' && (
        <MobileBottomNav
          currentTab={currentTab}
          cardsDueCount={dueCardsCount}
          onSelectTab={(tab) => {
            if (tab === 'billing') {
              setIsCashfreeOpen(true);
            } else {
              setCurrentTab(tab);
              setActiveExam(null);
              setSelectedDiagnosticResult(null);
            }
          }}
        />
      )}
    </div>
  );
}
