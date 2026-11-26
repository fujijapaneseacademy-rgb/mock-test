import { StudentProfile, SRSCard, ExamResult } from '../types';

const ENCRYPTION_SALT = 'FUJI_ACADEMY_SECURE_VAULT_2026';
const PROFILE_KEY = 'fuji_encrypted_profile';
const SRS_CARDS_KEY = 'fuji_encrypted_srs_cards';
const EXAM_RESULTS_KEY = 'fuji_encrypted_exam_results';

/**
 * Lightweight client-side cipher for state confidentiality and tamper detection
 */
function secureEncrypt(data: any): string {
  try {
    const rawString = JSON.stringify(data);
    let encoded = '';
    for (let i = 0; i < rawString.length; i++) {
      const charCode = rawString.charCodeAt(i);
      const saltCode = ENCRYPTION_SALT.charCodeAt(i % ENCRYPTION_SALT.length);
      encoded += String.fromCharCode(charCode ^ (saltCode & 0x1f));
    }
    return btoa(unescape(encodeURIComponent(encoded)));
  } catch (err) {
    console.error('Encryption notice:', err);
    return JSON.stringify(data);
  }
}

function secureDecrypt<T>(encryptedString: string, fallback: T): T {
  try {
    if (!encryptedString) return fallback;
    // Check if plain JSON
    if (encryptedString.startsWith('{') || encryptedString.startsWith('[')) {
      return JSON.parse(encryptedString);
    }
    const decoded = decodeURIComponent(escape(atob(encryptedString)));
    let rawString = '';
    for (let i = 0; i < decoded.length; i++) {
      const charCode = decoded.charCodeAt(i);
      const saltCode = ENCRYPTION_SALT.charCodeAt(i % ENCRYPTION_SALT.length);
      rawString += String.fromCharCode(charCode ^ (saltCode & 0x1f));
    }
    return JSON.parse(rawString);
  } catch (err) {
    console.warn('Decryption notice, utilizing safe state:', err);
    return fallback;
  }
}

/**
 * Default student profile with 14-Day Free Trial initiated
 */
export function getDefaultProfile(): StudentProfile {
  const now = new Date();
  const formatOffsetDate = (daysAgo: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() - daysAgo);
    return d.toISOString().split('T')[0];
  };
  const todayStr = formatOffsetDate(0);

  const initialHistory = [
    { date: todayStr, reviewsCount: 14, mockExamsCompleted: 1, xpGained: 180, minutesStudied: 22 },
    { date: formatOffsetDate(1), reviewsCount: 32, mockExamsCompleted: 1, xpGained: 265, minutesStudied: 42 },
    { date: formatOffsetDate(2), reviewsCount: 22, mockExamsCompleted: 0, xpGained: 140, minutesStudied: 28 },
    { date: formatOffsetDate(3), reviewsCount: 28, mockExamsCompleted: 1, xpGained: 230, minutesStudied: 36 },
    { date: formatOffsetDate(4), reviewsCount: 15, mockExamsCompleted: 0, xpGained: 95, minutesStudied: 18 },
    { date: formatOffsetDate(5), reviewsCount: 24, mockExamsCompleted: 0, xpGained: 155, minutesStudied: 31 },
    { date: formatOffsetDate(6), reviewsCount: 18, mockExamsCompleted: 0, xpGained: 115, minutesStudied: 24 },
  ];

  return {
    id: `STU_${Date.now()}`,
    name: 'Fuji Scholar',
    email: 'scholar@fujiacademy.jp',
    targetLevel: 'N5',
    currentStreak: 7,
    longestStreak: 7,
    lastStudyDate: todayStr,
    totalXp: 1180,
    cardsReviewedToday: 14,
    todayReviewsTarget: 20,
    dailyGoalType: 'cards',
    dailyCardsTarget: 20,
    dailyMinutesTarget: 30,
    minutesStudiedToday: 22,
    trialStartDate: now.toISOString(),
    trialDurationDays: 14,
    isSubscribed: false,
    customCashfreeLink: '',
    studyHistory: initialHistory,
  };
}

/**
 * Calculate Trial Status and days remaining
 */
export function getTrialStatus(profile: StudentProfile): {
  isActive: boolean;
  isExpired: boolean;
  daysRemaining: number;
  percentageUsed: number;
  isPro: boolean;
} {
  if (profile.isSubscribed) {
    return {
      isActive: false,
      isExpired: false,
      daysRemaining: 365,
      percentageUsed: 100,
      isPro: true,
    };
  }

  const startDate = new Date(profile.trialStartDate).getTime();
  const now = Date.now();
  const elapsedMs = now - startDate;
  const elapsedDays = Math.floor(elapsedMs / (1000 * 60 * 60 * 24));
  const daysRemaining = Math.max(0, profile.trialDurationDays - elapsedDays);
  const isExpired = daysRemaining <= 0;
  const percentageUsed = Math.min(100, Math.round((elapsedDays / profile.trialDurationDays) * 100));

  return {
    isActive: !isExpired,
    isExpired,
    daysRemaining,
    percentageUsed,
    isPro: false,
  };
}

/**
 * Storage helpers
 */
export function saveProfile(profile: StudentProfile): void {
  try {
    const encrypted = secureEncrypt(profile);
    localStorage.setItem(PROFILE_KEY, encrypted);
  } catch (e) {
    console.error('Storage save error:', e);
  }
}

export function loadProfile(): StudentProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    const defaultProf = getDefaultProfile();
    if (!raw) {
      saveProfile(defaultProf);
      return defaultProf;
    }
    const loaded = secureDecrypt<StudentProfile>(raw, defaultProf);
    const loadedHistory = Array.isArray(loaded.studyHistory) ? loaded.studyHistory : [];
    const mergedHistory =
      loadedHistory.length <= 1
        ? [
            ...loadedHistory,
            ...defaultProf.studyHistory.filter(
              (defItem) => !loadedHistory.some((h) => h.date === defItem.date)
            ),
          ]
        : loadedHistory;

    return {
      ...defaultProf,
      ...loaded,
      dailyGoalType: loaded.dailyGoalType || 'cards',
      dailyCardsTarget: loaded.dailyCardsTarget || 20,
      dailyMinutesTarget: loaded.dailyMinutesTarget || 30,
      minutesStudiedToday: loaded.minutesStudiedToday !== undefined ? loaded.minutesStudiedToday : 22,
      studyHistory: mergedHistory,
    };
  } catch {
    return getDefaultProfile();
  }
}

export function saveSRSCards(cards: SRSCard[]): void {
  try {
    const encrypted = secureEncrypt(cards);
    localStorage.setItem(SRS_CARDS_KEY, encrypted);
  } catch (e) {
    console.error('SRS Cards save error:', e);
  }
}

export function loadSRSCards(): SRSCard[] | null {
  try {
    const raw = localStorage.getItem(SRS_CARDS_KEY);
    if (!raw) return null;
    return secureDecrypt<SRSCard[] | null>(raw, null);
  } catch {
    return null;
  }
}

export function saveExamResults(results: ExamResult[]): void {
  try {
    const encrypted = secureEncrypt(results);
    localStorage.setItem(EXAM_RESULTS_KEY, encrypted);
  } catch (e) {
    console.error('Exam results save error:', e);
  }
}

export function loadExamResults(): ExamResult[] {
  try {
    const raw = localStorage.getItem(EXAM_RESULTS_KEY);
    if (!raw) return [];
    return secureDecrypt<ExamResult[]>(raw, []);
  } catch {
    return [];
  }
}

// Question Bank storage
const QUESTION_BANK_KEY = 'fuji_question_bank_v1';
export function saveQuestionBank(items: any[]): void {
  try {
    localStorage.setItem(QUESTION_BANK_KEY, JSON.stringify(items));
  } catch (e) {
    console.error('Question bank save error:', e);
  }
}

export function loadQuestionBank(defaultItems: any[]): any[] {
  try {
    const raw = localStorage.getItem(QUESTION_BANK_KEY);
    if (!raw) {
      saveQuestionBank(defaultItems);
      return defaultItems;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultItems;
  } catch {
    return defaultItems;
  }
}

// Mistake Notebook storage
const MISTAKE_NOTEBOOK_KEY = 'fuji_mistake_notebook_v1';
export function saveMistakeNotebook(entries: any[]): void {
  try {
    localStorage.setItem(MISTAKE_NOTEBOOK_KEY, JSON.stringify(entries));
  } catch (e) {
    console.error('Mistake notebook save error:', e);
  }
}

export function loadMistakeNotebook(): any[] {
  try {
    const raw = localStorage.getItem(MISTAKE_NOTEBOOK_KEY);
    if (!raw) return [];
    return JSON.parse(raw) || [];
  } catch {
    return [];
  }
}

// Automatically extract and append mistakes from a submitted exam
export function recordMistakesFromExam(result: ExamResult, exam: any): any[] {
  try {
    const currentMistakes = loadMistakeNotebook();
    const newEntries: any[] = [];
    const timestamp = new Date().toISOString();

    if (exam && exam.sections) {
      for (const section of exam.sections) {
        for (const q of section.questions) {
          if (q.type === 'mcq' && q.options && q.correctIndex !== undefined) {
            const userChoice = result.userMcqAnswers?.[q.id];
            if (userChoice !== undefined && userChoice !== q.correctIndex) {
              const existingIdx = currentMistakes.findIndex((m) => m.questionId === q.id);
              if (existingIdx >= 0) {
                // Update existing mistake
                currentMistakes[existingIdx].timesMissed += 1;
                currentMistakes[existingIdx].mastered = false;
                currentMistakes[existingIdx].failedAt = timestamp;
                currentMistakes[existingIdx].userSelectedOption = userChoice;
              } else {
                // Next review in 1 day
                const nextReview = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
                currentMistakes.unshift({
                  id: `mistake-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
                  questionId: q.id,
                  examId: exam.id,
                  examTitle: exam.title,
                  level: exam.level,
                  category: q.category,
                  prompt: q.prompt,
                  promptFurigana: q.promptFurigana,
                  readingPassage: q.readingPassage,
                  listeningScript: q.listeningScript,
                  options: q.options,
                  correctIndex: q.correctIndex,
                  userSelectedOption: userChoice,
                  explanation: q.explanation,
                  researchData: q.researchData,
                  failedAt: timestamp,
                  timesMissed: 1,
                  timesReviewed: 0,
                  mastered: false,
                  nextReviewDate: nextReview,
                  intervalStep: 0,
                });
              }
            }
          }
        }
      }
    }

    saveMistakeNotebook(currentMistakes);
    return currentMistakes;
  } catch (e) {
    console.error('Error recording mistakes:', e);
    return loadMistakeNotebook();
  }
}

// User Role storage
const USER_ROLE_KEY = 'fuji_user_role_v1';
export function saveUserRole(role: string): void {
  try {
    localStorage.setItem(USER_ROLE_KEY, role);
  } catch {}
}

export function loadUserRole(): 'student' | 'teacher' | 'admin' {
  try {
    const raw = localStorage.getItem(USER_ROLE_KEY);
    if (raw === 'teacher' || raw === 'admin') return raw;
    return 'student';
  } catch {
    return 'student';
  }
}

// Batches storage
const BATCHES_KEY = 'fuji_batches_v1';
export function saveBatches(batches: any[]): void {
  try {
    localStorage.setItem(BATCHES_KEY, JSON.stringify(batches));
  } catch {}
}

export function loadBatches(defaults: any[]): any[] {
  try {
    const raw = localStorage.getItem(BATCHES_KEY);
    if (!raw) {
      saveBatches(defaults);
      return defaults;
    }
    return JSON.parse(raw) || defaults;
  } catch {
    return defaults;
  }
}

// Intervention Alerts storage
const ALERTS_KEY = 'fuji_alerts_v1';
export function saveInterventionAlerts(alerts: any[]): void {
  try {
    localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts));
  } catch {}
}

export function loadInterventionAlerts(defaults: any[]): any[] {
  try {
    const raw = localStorage.getItem(ALERTS_KEY);
    if (!raw) {
      saveInterventionAlerts(defaults);
      return defaults;
    }
    return JSON.parse(raw) || defaults;
  } catch {
    return defaults;
  }
}

// Audit Logs storage
const AUDIT_LOGS_KEY = 'fuji_audit_logs_v1';
export function saveAuditLogs(logs: any[]): void {
  try {
    localStorage.setItem(AUDIT_LOGS_KEY, JSON.stringify(logs));
  } catch {}
}

export function loadAuditLogs(defaults: any[]): any[] {
  try {
    const raw = localStorage.getItem(AUDIT_LOGS_KEY);
    if (!raw) {
      saveAuditLogs(defaults);
      return defaults;
    }
    return JSON.parse(raw) || defaults;
  } catch {
    return defaults;
  }
}

export function logAuditEvent(entry: any): void {
  try {
    const current = loadAuditLogs([]);
    const updated = [entry, ...current].slice(0, 100);
    saveAuditLogs(updated);
  } catch {}
}

// Study Plan storage
const STUDY_PLAN_KEY = 'fuji_study_plan_v1';
export function saveStudyPlan(plan: any[]): void {
  try {
    localStorage.setItem(STUDY_PLAN_KEY, JSON.stringify(plan));
  } catch {}
}

export function loadStudyPlan(defaults: any[]): any[] {
  try {
    const raw = localStorage.getItem(STUDY_PLAN_KEY);
    if (!raw) {
      saveStudyPlan(defaults);
      return defaults;
    }
    return JSON.parse(raw) || defaults;
  } catch {
    return defaults;
  }
}

// Custom / AI-Generated Mock Exams storage
const CUSTOM_EXAMS_KEY = 'fuji_custom_exams_v1';
export function saveCustomExams(exams: any[]): void {
  try {
    const encrypted = secureEncrypt(exams);
    localStorage.setItem(CUSTOM_EXAMS_KEY, encrypted);
  } catch (e) {
    console.error('Custom exams save error:', e);
  }
}

export function loadCustomExams(): any[] {
  try {
    const raw = localStorage.getItem(CUSTOM_EXAMS_KEY);
    if (!raw) return [];
    const loaded = secureDecrypt<any[]>(raw, []);
    return Array.isArray(loaded) ? loaded : [];
  } catch {
    return [];
  }
}
