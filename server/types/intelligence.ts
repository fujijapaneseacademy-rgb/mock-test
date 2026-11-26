export type UserRole = 'student' | 'teacher' | 'admin';
export type JLPTLevel = 'N5' | 'N4' | 'N3' | 'N2' | 'N1' | '5Q' | '4Q' | '3Q' | '2Q' | '1Q';
export type ExamTrack = 'jlpt' | 'nat_test';
export type MembershipTier = 'free' | 'pro' | 'premium';
export type ApprovalStatus = 'draft' | 'ai_generated' | 'pending_review' | 'approved' | 'rejected' | 'archived';
export type ScheduleFrequency = 'daily' | 'weekly' | 'monthly' | 'pre_exam' | 'manual';

export interface ResearchSource {
  id: string;
  sourceName: string;
  url: string;
  allowedDomain: string;
  sourceCategory:
    | 'official_jlpt'
    | 'japan_foundation'
    | 'open_dictionary'
    | 'open_corpus'
    | 'academic_paper'
    | 'competitor_public'
    | 'admin_upload';
  permissionStatus: 'permitted' | 'pending_review' | 'restricted' | 'blocked';
  copyrightLicense: string;
  allowedUsage: string;
  lastCheckedAt: string | null;
  lastModifiedAt: string | null;
  reliabilityScore: number;
  monitoringFrequency: ScheduleFrequency;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SourcePermission {
  id: string;
  sourceId: string;
  robotsTxtAllowed: boolean;
  allowsPdfDownload: boolean;
  allowsTextExtraction: boolean;
  allowsDerivativeQuestions: boolean;
  attributionRequired: boolean;
  attributionText?: string;
  verifiedBy: string;
  verifiedAt: string;
}

export interface ResearchJob {
  id: string;
  jobType: 'daily' | 'weekly' | 'monthly' | 'pre_exam' | 'manual' | 'competitor_scan';
  targetLevel: JLPTLevel;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'paused' | 'cancelled';
  currentAgent: string | null;
  retryCount: number;
  maxRetries: number;
  sourcesChecked: number;
  documentsDiscovered: number;
  documentsProcessed: number;
  findingsGenerated: number;
  questionsDrafted: number;
  questionsValidated: number;
  questionsRejected: number;
  estimatedCostUsd: number;
  errorMessage?: string;
  triggeredBy: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface ResearchDocument {
  id: string;
  sourceId: string;
  jobId?: string;
  title: string;
  sourceUrl: string;
  documentType: 'html' | 'pdf' | 'rss' | 'api_json' | 'admin_upload';
  licenseInfo: string;
  checksumSha256: string;
  rawText: string;
  storagePath?: string;
  publicationDate?: string;
  currentVersion: number;
  processingStatus: 'ingested' | 'processing' | 'processed' | 'failed' | 'duplicate';
  contentCategories: string[];
  extractedAt?: string;
  createdAt: string;
}

export interface ResearchDocumentVersion {
  id: string;
  documentId: string;
  versionNumber: number;
  checksumSha256: string;
  diffSummary: string;
  createdAt: string;
}

export interface ExtractedContentRecord {
  id: string;
  documentId: string;
  jlptLevel: JLPTLevel;
  contentType:
    | 'vocabulary'
    | 'kanji'
    | 'grammar'
    | 'reading_passage'
    | 'listening_script'
    | 'question_structure'
    | 'table'
    | 'announcement';
  structuredPayload: Record<string, any>;
  extractionMethod: string;
  ocrUsed: boolean;
  confidenceScore: number;
  createdAt: string;
}

export interface ResearchFinding {
  id: string;
  jobId?: string;
  documentId?: string;
  jlptLevel: JLPTLevel;
  findingType:
    | 'official_update'
    | 'pattern_shift'
    | 'coverage_gap'
    | 'new_vocabulary'
    | 'new_grammar'
    | 'new_kanji'
    | 'difficulty_insight';
  title: string;
  summary: string;
  evidenceType: 'observed_fact' | 'ai_estimate';
  sourceUrl?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface TopicIntelligenceItem {
  id: string;
  track: ExamTrack;
  jlptLevel: JLPTLevel;
  topicCategory: string;
  topicName: string;
  observedDocumentCount: number;
  currentAcademyCoverage: number;
  coverageGapScore: number;
  difficultyRating: string;
  avgSolvingSeconds: number;
  distractorPatterns: string[];
  contextualNotes: string;
  isAiEstimate: boolean;
  updatedAt: string;
}

export interface QuestionBlueprint {
  id: string;
  track: ExamTrack;
  jlptLevel: JLPTLevel;
  category: string;
  mondaiLabel: string;
  promptTemplate: string;
  optionCount: number;
  estimatedSeconds: number;
  difficultyBand: 'foundation' | 'standard' | 'challenging' | 'mastery';
  distractorRules: string[];
  createdAt: string;
}

export interface QuestionValidationRecord {
  id: string;
  questionId: string;
  validatorModel: string;
  grammarOk: boolean;
  vocabOk: boolean;
  kanjiReadingsOk: boolean;
  hiraganaKatakanaOk: boolean;
  naturalnessScore: number;
  answerUnambiguous: boolean;
  distractorQualityScore: number;
  explanationAccurate: boolean;
  jlptLevelSuitable: boolean;
  duplicateSimilarity: number;
  copyrightSimilarity: number;
  overallConfidence: number;
  passed: boolean;
  issues: string[];
  createdAt: string;
}

export interface IntelligenceQuestion {
  id: string;
  jobId?: string;
  blueprintId?: string;
  track: ExamTrack;
  jlptLevel: JLPTLevel;
  category: string;
  mondaiLabel: string;
  difficulty: 'foundation' | 'standard' | 'challenging' | 'mastery';
  prompt: string;
  promptFurigana?: string;
  readingPassage?: string;
  listeningScript?: string;
  audioText?: string;
  audioStoragePath?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  incorrectOptionExplanations: string[];
  vocabularyMappings: string[];
  grammarMappings: string[];
  kanjiMappings: string[];
  sourceReferences: { sourceName: string; url: string; license: string }[];
  generationModel: string;
  generatedAt: string;
  validationStatus: 'pending' | 'passed' | 'failed';
  approvalStatus: ApprovalStatus;
  membershipTier: MembershipTier;
  version: number;
  publishedAt?: string;
  researchData?: Record<string, any>;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface QuestionVersionRecord {
  id: string;
  questionId: string;
  versionNumber: number;
  snapshot: Partial<IntelligenceQuestion>;
  changedBy: string;
  changeReason: string;
  createdAt: string;
}

export interface QuestionReviewQueueItem {
  id: string;
  questionId: string;
  assignedTeacherEmail?: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'pending' | 'in_review' | 'regeneration_requested' | 'completed';
  validationWarnings: string[];
  duplicateWarnings: string[];
  createdAt: string;
  updatedAt: string;
}

export interface VocabularyLibraryItem {
  id: string;
  jlptLevel: JLPTLevel;
  term: string;
  reading: string;
  romaji?: string;
  meaning: string;
  pitchAccent?: string;
  partOfSpeech?: string;
  exampleJp?: string;
  exampleEn?: string;
  sourceDocumentId?: string;
  approvalStatus: ApprovalStatus;
  membershipTier: MembershipTier;
  version: number;
  createdAt: string;
}

export interface GrammarLibraryItem {
  id: string;
  jlptLevel: JLPTLevel;
  pattern: string;
  reading?: string;
  meaning: string;
  structure: string;
  nuance?: string;
  formationRules: string[];
  exampleJp?: string;
  exampleEn?: string;
  sourceDocumentId?: string;
  approvalStatus: ApprovalStatus;
  membershipTier: MembershipTier;
  version: number;
  createdAt: string;
}

export interface KanjiLibraryItem {
  id: string;
  jlptLevel: JLPTLevel;
  kanji: string;
  onyomi?: string;
  kunyomi?: string;
  meaning: string;
  strokes?: number;
  radical?: string;
  examples: { word: string; reading: string; meaning: string }[];
  sourceDocumentId?: string;
  approvalStatus: ApprovalStatus;
  membershipTier: MembershipTier;
  version: number;
  createdAt: string;
}

export interface ReadingLibraryItem {
  id: string;
  jlptLevel: JLPTLevel;
  title: string;
  passageJp: string;
  passageEn?: string;
  wordCount: number;
  sourceDocumentId?: string;
  approvalStatus: ApprovalStatus;
  membershipTier: MembershipTier;
  version: number;
  createdAt: string;
}

export interface ListeningLibraryItem {
  id: string;
  jlptLevel: JLPTLevel;
  title: string;
  scriptJp: string;
  audioText: string;
  audioStoragePath?: string;
  speakers: string[];
  sourceDocumentId?: string;
  approvalStatus: ApprovalStatus;
  membershipTier: MembershipTier;
  version: number;
  createdAt: string;
}

export interface LearningContentVersion {
  id: string;
  contentTable: string;
  contentId: string;
  versionNumber: number;
  changedBy: string;
  snapshot: Record<string, any>;
  createdAt: string;
}

export interface ExamTemplateRecord {
  id: string;
  track: ExamTrack;
  jlptLevel: JLPTLevel;
  title: string;
  isFreeImmutable: boolean;
  isActiveLocked: boolean;
  membershipTier: MembershipTier;
  durationMinutes: number;
  totalPoints: number;
  passingScore: number;
  version: number;
  createdAt: string;
}

export interface ExamTemplateQuestionLink {
  id: string;
  templateId: string;
  questionId: string;
  sectionId: string;
  sortOrder: number;
}

export interface CompetitorProfile {
  id: string;
  name: string;
  websiteUrl: string;
  focusAreas: string[];
  publicPricingSummary: string;
  isActive: boolean;
  createdAt: string;
}

export interface CompetitorObservation {
  id: string;
  competitorId: string;
  observationType: 'feature_release' | 'pricing_change' | 'mock_exam_update' | 'study_roadmap' | 'learning_module';
  title: string;
  summary: string;
  sourceUrl: string;
  observedAt: string;
}

export interface CompetitorReport {
  id: string;
  reportMonth: string;
  summary: string;
  featureGaps: string[];
  recommendations: string[];
  createdAt: string;
}

export interface TeacherApprovalRecord {
  id: string;
  questionId: string;
  teacherEmail: string;
  action: 'approved' | 'rejected' | 'edited' | 'requested_regeneration' | 'reassigned' | 'archived';
  notes?: string;
  createdAt: string;
}

export interface PublishingEvent {
  id: string;
  entityType: string;
  entityId: string;
  versionNumber: number;
  publishedBy: string;
  targetTiers: MembershipTier[];
  publishedAt: string;
}

export interface MembershipEntitlement {
  tier: MembershipTier;
  allowsFixedFreeTemplates: boolean;
  allowsNewApprovedQuestions: boolean;
  allowsExpandedLibraries: boolean;
  allowsAdaptiveMockExams: boolean;
  allowsAiExplanations: boolean;
  allowsWeaknessRevision: boolean;
  monthlyAiTutorQuota: number;
  updatedAt: string;
}

export interface StudentLearningProgressRecord {
  id: string;
  userId: string;
  jlptLevel: JLPTLevel;
  weakCategories: string[];
  weakGrammarPatterns: string[];
  weakVocabularyTerms: string[];
  weakKanjiChars: string[];
  recommendedSrsCards: { term: string; reading: string; meaning: string; category: string }[];
  lastExamId?: string;
  updatedAt: string;
}

export interface AiUsageLog {
  id: string;
  jobId?: string;
  agentName: string;
  modelName: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number;
  latencyMs: number;
  success: boolean;
  createdAt: string;
}

export interface ResearchAuditLog {
  id: string;
  actor: string;
  role: UserRole;
  action: string;
  entityType?: string;
  entityId?: string;
  details: string;
  status: 'info' | 'success' | 'warning' | 'error';
  createdAt: string;
}

export interface SchedulerConfig {
  paused: boolean;
  dailyEnabled: boolean;
  weeklyEnabled: boolean;
  monthlyEnabled: boolean;
  preExamEnabled: boolean;
  targetExamDate: string; // YYYY-MM-DD
  lastDailyRunAt: string | null;
  lastWeeklyRunAt: string | null;
  lastMonthlyRunAt: string | null;
  lastPreExamRunAt: string | null;
  monthlyBudgetUsd: number;
}
