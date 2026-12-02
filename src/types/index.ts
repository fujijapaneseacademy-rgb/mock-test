export type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1';
export type NATTestLevel = '5Q' | '4Q' | '3Q' | '2Q' | '1Q';
export type ExamTrack = 'jlpt' | 'nat_test';
export type ExamLevel = JLPTLevel | NATTestLevel;

export type CardState = 'new' | 'learning' | 'review' | 'mastered';

export interface SRSCard {
  id: string;
  level: JLPTLevel;
  category: 'vocabulary' | 'kanji' | 'grammar';
  term: string; // e.g. 勉強, 食べる, 桜
  reading: string; // e.g. べんきょう, たべる, さくら
  romaji: string;
  meaning: string;
  pitchAccent: string; // e.g. [0] Heiban, [1] Atamadaka
  partOfSpeech: string;
  exampleJp: string;
  exampleFurigana: string;
  exampleEn: string;
  mnemonic?: string;
  notes?: string;
  audioUrl?: string;
  
  // SuperMemo SM-2 parameters
  interval: number; // in days
  repetition: number;
  easeFactor: number; // default 2.5
  dueDate: string; // ISO date string
  lastReviewed: string | null;
  state: CardState;
}

export type SRSGrade = 1 | 3 | 4 | 5; // 1 = Again (<10m), 3 = Hard (1d), 4 = Good (3d), 5 = Easy (7d)

export type QuestionType = 'mcq' | 'open-ended';

export type QuestionCategory =
  | 'kanji-reading'
  | 'vocabulary-context'
  | 'grammar-structure'
  | 'reading-comprehension'
  | 'listening-comprehension'
  | 'production-writing';

export interface DistractorAnalysisItem {
  optionIndex: number;
  optionText: string;
  isCorrect: boolean;
  explanation: string;
  trapType?: string; // e.g. 'Similar Kanji', 'Incorrect Particle', 'Transitive/Intransitive Mixup'
}

export interface QuestionResearchData {
  grammarPoint: string;
  grammarFormula: string;
  englishExplanation: string;
  englishMeaning?: string;
  romaji?: string;
  particleAnalysis?: string;
  syntaxBreakdown?: {
    part: string;
    role: string;
    detail: string;
  }[];
  distractorAnalysis: DistractorAnalysisItem[];
  translation: string;
  furiganaText?: string;
  officialRuleReference?: string;
  commonPitfall?: string;
  practiceTip?: string;
}

export interface ExamQuestion {
  id: string;
  type: QuestionType;
  track?: ExamTrack;
  level?: string;
  mondaiLabel?: string; // e.g. '問題 1 (漢字読み)', '問題 2 (文脈規定)'
  prompt: string;
  promptFurigana?: string;
  readingPassage?: string;
  listeningScript?: string;
  audioText?: string;
  audioUrl?: string;
  imageUrl?: string;
  optionImages?: string[];
  orderTiles?: string[];
  options?: string[];
  correctIndex?: number;
  modelAnswer?: string;
  explanation: string;
  points: number;
  category: QuestionCategory;
  rubricFocus?: string;
  researchData?: QuestionResearchData;
}

export interface ExamSection {
  id: string;
  title: string;
  japaneseTitle: string;
  description: string;
  maxPoints: number;
  passingScore?: number; // Sectional minimum cutoff points
  minPassPercentage?: number; // e.g. 25% for NAT-TEST, 31.6% for JLPT
  questions: ExamQuestion[];
}

export interface MockExam {
  id: string;
  track: ExamTrack;
  level: JLPTLevel | NATTestLevel;
  equivalentLevelLabel?: string; // e.g. 'Equivalent to JLPT N3' or 'NAT-TEST 3Q Equivalent'
  title: string;
  subtitle: string;
  yearReference: string;
  durationMinutes: number;
  totalPoints: number;
  passingScore: number;
  sectionalCutoffRule: string; // e.g. 'Must score >= 19/60 in every section' or 'Must score >= 25% in each section'
  sections: ExamSection[];
}

export interface OpenEndedCritique {
  questionPrompt: string;
  userText: string;
  correction: string;
  feedback: string;
  score?: number;
}

export interface TargetedDrill {
  question: string;
  answer: string;
  hint: string;
}

export interface AIDiagnostic {
  overallSummary: string;
  scoreOutOf100: number;
  grammarAnalysis: string;
  particleMastery: string;
  kanjiVocabularyFeedback: string;
  openEndedCritique: OpenEndedCritique[];
  actionableSteps: string[];
  targetedPracticeDrill: TargetedDrill[];
}

export interface SectionScoreReport {
  sectionId: string;
  sectionTitle: string;
  japaneseTitle: string;
  earned: number;
  total: number;
  percentage: number;
  passedCutoff: boolean;
  minRequiredPoints: number;
}

export interface ExamResult {
  id: string;
  examId: string;
  track: ExamTrack;
  level: JLPTLevel | NATTestLevel;
  examTitle: string;
  testMode: 'timed-exam' | 'study-research';
  timestamp: string;
  score: number;
  maxScore: number;
  percentage: number;
  passedOverall: boolean;
  passedSectionalCutoff: boolean;
  passedFinal: boolean; // Must pass overall AND pass all sectional cutoffs!
  failedSections: string[];
  certificateNumber?: string;
  timeSpentSeconds: number;
  sectionBreakdown: SectionScoreReport[];
  userMcqAnswers: Record<string, number>;
  userOpenEndedAnswers: Record<string, string>;
  flaggedQuestions?: string[];
  aiDiagnostic: AIDiagnostic;
  source?: 'gemini-ai' | 'pedagogical-engine';
}

export interface StudentProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  googleSub?: string;
  authProvider?: 'google' | 'guest';
  targetLevel: JLPTLevel;
  examDate?: string;
  reminderOptIn?: boolean;
  reminderTime?: string;
  currentStreak: number;
  longestStreak: number;
  lastStudyDate: string; // YYYY-MM-DD
  totalXp: number;
  cardsReviewedToday: number;
  todayReviewsTarget: number;
  dailyGoalType: 'cards' | 'time';
  dailyCardsTarget: number;
  dailyMinutesTarget: number;
  minutesStudiedToday: number;
  trialStartDate: string; // ISO string
  trialDurationDays: number;
  isSubscribed: boolean;
  subscriptionPlan?: 'monthly' | 'annual' | 'lifetime';
  subscriptionExpiryDate?: string;
  customCashfreeLink?: string;
  studyHistory: {
    date: string;
    reviewsCount: number;
    mockExamsCompleted: number;
    xpGained: number;
    minutesStudied?: number;
  }[];
}

export interface GrammarItem {
  id: string;
  level: JLPTLevel;
  pattern: string;
  reading: string;
  meaning: string;
  structure: string;
  exampleJp: string;
  exampleEn: string;
  notes: string;
  category?: string;
  formationRules?: string[];
  nuance?: string;
}

export interface KanjiItem {
  id: string;
  level: JLPTLevel;
  kanji: string;
  onyomi: string;
  kunyomi: string;
  meaning: string;
  strokes: number;
  radical: string;
  examples: { word: string; reading: string; meaning: string }[];
}

export type UserRole = 'student' | 'teacher' | 'admin';

export type QuestionApprovalStatus = 'draft' | 'ai_generated' | 'pending_review' | 'approved' | 'rejected';

export interface QuestionBankItem {
  id: string; // e.g. 'FJ-N5-V-0001'
  level: JLPTLevel;
  category: QuestionCategory;
  mondaiLabel: string;
  prompt: string;
  promptFurigana?: string;
  readingPassage?: string;
  listeningScript?: string;
  audioText?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  points: number;
  rubricFocus?: string;
  approvalStatus: QuestionApprovalStatus;
  author: string;
  reviewerNotes?: string;
  version: number;
  tags: string[];
  createdAt: string;
  researchData?: QuestionResearchData;
}

export interface StudentInBatch {
  id: string;
  name: string;
  email: string;
  avgScore: number;
  streak: number;
  attendance: number;
  riskLevel: 'low' | 'medium' | 'high';
  lastExamScore?: number;
  cardsDueCount: number;
}

export interface Batch {
  id: string;
  name: string;
  targetLevel: JLPTLevel;
  teacherId: string;
  teacherName: string;
  studentCount: number;
  averageScore: number;
  nextExamDate: string;
  students: StudentInBatch[];
}

export interface TeacherInterventionAlert {
  id: string;
  studentId: string;
  studentName: string;
  batchName: string;
  type: 'declining_scores' | 'missed_mock_exam' | 'weak_listening' | 'low_srs_streak' | 'sectional_cutoff_risk';
  severity: 'critical' | 'warning' | 'info';
  message: string;
  recommendedAction: string;
  resolved: boolean;
  timestamp: string;
}

export interface MistakeNotebookEntry {
  id: string;
  questionId: string;
  examId: string;
  examTitle: string;
  level: string;
  category: QuestionCategory;
  prompt: string;
  promptFurigana?: string;
  readingPassage?: string;
  listeningScript?: string;
  options: string[];
  correctIndex: number;
  userSelectedOption: number;
  explanation: string;
  researchData?: QuestionResearchData;
  failedAt: string;
  timesMissed: number;
  timesReviewed: number;
  mastered: boolean;
  nextReviewDate: string;
  intervalStep: number; // 0: 1d, 1: 3d, 2: 7d, 3: 14d, 4: 30d
}

export interface StudyPlanItem {
  id: string;
  dayOfWeek: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  title: string;
  category: 'kanji' | 'grammar' | 'listening' | 'reading' | 'mock-exam';
  durationMinutes: number;
  completed: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  role: UserRole;
  action: string;
  details: string;
  status: 'success' | 'warning' | 'error';
}
