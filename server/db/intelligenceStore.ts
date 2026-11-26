import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  ResearchSource,
  SourcePermission,
  ResearchJob,
  ResearchDocument,
  ResearchDocumentVersion,
  ExtractedContentRecord,
  ResearchFinding,
  TopicIntelligenceItem,
  QuestionBlueprint,
  IntelligenceQuestion,
  QuestionVersionRecord,
  QuestionValidationRecord,
  QuestionReviewQueueItem,
  VocabularyLibraryItem,
  GrammarLibraryItem,
  KanjiLibraryItem,
  ReadingLibraryItem,
  ListeningLibraryItem,
  LearningContentVersion,
  ExamTemplateRecord,
  ExamTemplateQuestionLink,
  CompetitorProfile,
  CompetitorObservation,
  CompetitorReport,
  TeacherApprovalRecord,
  PublishingEvent,
  MembershipEntitlement,
  StudentLearningProgressRecord,
  AiUsageLog,
  ResearchAuditLog,
  SchedulerConfig,
  MembershipTier,
  JLPTLevel,
  UserRole,
} from '../types/intelligence.js';
import {
  batchCloudflareD1,
  D1Statement,
  isCloudflareD1Configured,
  isCloudflareKvConfigured,
  kvGetJson,
  kvPutJson,
  queryCloudflareD1,
} from './cloudflareClient.js';

export type ActiveStorageBackend =
  | 'cloudflare-d1+kv'
  | 'cloudflare-d1'
  | 'cloudflare-kv'
  | 'supabase'
  | 'local-json';

export interface StorageStatus {
  supabaseConfigured: boolean;
  cloudflareD1Configured: boolean;
  cloudflareKvConfigured: boolean;
  activeStorageBackend: ActiveStorageBackend;
  cloudHydratedFrom: string | null;
  lastCloudSyncAt: string | null;
  lastCloudSyncError: string | null;
}

export interface IntelligenceDatabaseState {
  research_sources: ResearchSource[];
  source_permissions: SourcePermission[];
  research_jobs: ResearchJob[];
  research_documents: ResearchDocument[];
  research_document_versions: ResearchDocumentVersion[];
  extracted_content: ExtractedContentRecord[];
  research_findings: ResearchFinding[];
  jlpt_topic_intelligence: TopicIntelligenceItem[];
  jlpt_question_blueprints: QuestionBlueprint[];
  question_bank: IntelligenceQuestion[];
  question_versions: QuestionVersionRecord[];
  question_validations: QuestionValidationRecord[];
  question_review_queue: QuestionReviewQueueItem[];
  vocabulary_library: VocabularyLibraryItem[];
  grammar_library: GrammarLibraryItem[];
  kanji_library: KanjiLibraryItem[];
  reading_library: ReadingLibraryItem[];
  listening_library: ListeningLibraryItem[];
  learning_content_versions: LearningContentVersion[];
  exam_templates: ExamTemplateRecord[];
  exam_template_questions: ExamTemplateQuestionLink[];
  competitor_profiles: CompetitorProfile[];
  competitor_observations: CompetitorObservation[];
  competitor_reports: CompetitorReport[];
  teacher_approvals: TeacherApprovalRecord[];
  publishing_events: PublishingEvent[];
  membership_entitlements: Record<MembershipTier, MembershipEntitlement>;
  student_learning_progress: StudentLearningProgressRecord[];
  ai_usage_logs: AiUsageLog[];
  research_audit_logs: ResearchAuditLog[];
  scheduler_config: SchedulerConfig;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'intelligence-store.json');
const KV_STATE_KEY = 'fuji_intelligence_state_v1';

const REQUIRED_D1_TABLES = [
  'research_sources',
  'source_permissions',
  'research_jobs',
  'research_documents',
  'research_document_versions',
  'extracted_content',
  'research_findings',
  'jlpt_topic_intelligence',
  'jlpt_question_blueprints',
  'question_bank',
  'question_versions',
  'question_validations',
  'question_review_queue',
  'vocabulary_library',
  'grammar_library',
  'kanji_library',
  'reading_library',
  'listening_library',
  'learning_content_versions',
  'exam_templates',
  'exam_template_questions',
  'competitor_profiles',
  'competitor_observations',
  'competitor_reports',
  'teacher_approvals',
  'publishing_events',
  'membership_entitlements',
  'student_learning_progress',
  'ai_usage_logs',
  'research_audit_logs',
  'scheduler_config',
] as const;

function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== 'string') return value as T;
  if (!value.trim()) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function toBool(value: unknown, fallback = false): boolean {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return value === '1' || value.toLowerCase() === 'true';
  return Boolean(value);
}

function toSqlBool(value: boolean | undefined | null, fallback = false): number {
  return (value ?? fallback) ? 1 : 0;
}

function splitSqlStatements(sqlText: string): string[] {
  const statements: string[] = [];
  let current = '';
  let inSingleQuote = false;
  let inLineComment = false;
  let inBlockComment = false;

  for (let i = 0; i < sqlText.length; i++) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];

    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }

    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }

    if (!inSingleQuote) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        i++;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        i++;
        continue;
      }
      if (ch === "'") {
        inSingleQuote = true;
        current += ch;
        continue;
      }
      if (ch === ';') {
        const trimmed = current.trim();
        if (trimmed) statements.push(trimmed);
        current = '';
        continue;
      }
      current += ch;
    } else {
      current += ch;
      if (ch === "'" && next === "'") {
        current += next;
        i++;
      } else if (ch === "'") {
        inSingleQuote = false;
      }
    }
  }

  const trailing = current.trim();
  if (trailing) statements.push(trailing);
  return statements;
}

function resolveMigrationPath(): string {
  const cwdPath = path.resolve(process.cwd(), 'cloudflare', 'd1_intelligence_migration.sql');
  if (fs.existsSync(cwdPath)) return cwdPath;
  const moduleDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(moduleDir, '../../cloudflare/d1_intelligence_migration.sql');
}

function createInitialSeed(): IntelligenceDatabaseState {
  const now = new Date().toISOString();

  const sources: ResearchSource[] = [
    {
      id: 'src-jlpt-official',
      sourceName: 'Official JLPT Sample Questions & Announcements (JEES / Japan Foundation)',
      url: 'https://www.jlpt.jp/e/samples/sampleindex.html',
      allowedDomain: 'jlpt.jp',
      sourceCategory: 'official_jlpt',
      permissionStatus: 'permitted',
      copyrightLicense: 'Public Official Reference (Pattern Analysis Only — No Verbatim Republication)',
      allowedUsage: 'pattern_analysis_and_announcements',
      lastCheckedAt: null,
      lastModifiedAt: null,
      reliabilityScore: 1.0,
      monitoringFrequency: 'daily',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'src-japan-foundation',
      sourceName: 'Japan Foundation JF Standard & Minato Open Resources',
      url: 'https://www.jpf.go.jp/e/project/japanese/',
      allowedDomain: 'jpf.go.jp',
      sourceCategory: 'japan_foundation',
      permissionStatus: 'permitted',
      copyrightLicense: 'Public Educational Reference',
      allowedUsage: 'pattern_and_curriculum_alignment',
      lastCheckedAt: null,
      lastModifiedAt: null,
      reliabilityScore: 0.98,
      monitoringFrequency: 'weekly',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'src-edrdg-jmdict',
      sourceName: 'EDRDG JMdict / KANJIDIC2 Open Lexical Corpus',
      url: 'https://www.edrdg.org/wiki/index.php/JMdict-EDICT_Dictionary_Project',
      allowedDomain: 'edrdg.org',
      sourceCategory: 'open_dictionary',
      permissionStatus: 'permitted',
      copyrightLicense: 'CC-BY-SA-4.0',
      allowedUsage: 'vocabulary_kanji_extraction_with_attribution',
      lastCheckedAt: null,
      lastModifiedAt: null,
      reliabilityScore: 0.97,
      monitoringFrequency: 'weekly',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'src-tatoeba',
      sourceName: 'Tatoeba Japanese-English Open Sentence Corpus',
      url: 'https://tatoeba.org/en/downloads',
      allowedDomain: 'tatoeba.org',
      sourceCategory: 'open_corpus',
      permissionStatus: 'permitted',
      copyrightLicense: 'CC-BY-2.0',
      allowedUsage: 'example_sentence_reference_with_attribution',
      lastCheckedAt: null,
      lastModifiedAt: null,
      reliabilityScore: 0.9,
      monitoringFrequency: 'weekly',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'src-nat-test',
      sourceName: 'Japanese Language NAT-TEST Official Format Guide',
      url: 'https://www.nat-test.com/en/',
      allowedDomain: 'nat-test.com',
      sourceCategory: 'official_jlpt',
      permissionStatus: 'permitted',
      copyrightLicense: 'Public Official Reference (Format Analysis Only)',
      allowedUsage: 'pattern_analysis_and_schedule_monitoring',
      lastCheckedAt: null,
      lastModifiedAt: null,
      reliabilityScore: 0.96,
      monitoringFrequency: 'weekly',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const permissions: SourcePermission[] = sources.map((s) => ({
    id: `perm-${s.id}`,
    sourceId: s.id,
    robotsTxtAllowed: true,
    allowsPdfDownload: s.sourceCategory === 'official_jlpt' || s.sourceCategory === 'open_corpus',
    allowsTextExtraction: true,
    allowsDerivativeQuestions: true,
    attributionRequired: s.copyrightLicense.includes('CC-BY'),
    attributionText: s.copyrightLicense,
    verifiedBy: 'system_architect',
    verifiedAt: now,
  }));

  const blueprints: QuestionBlueprint[] = [
    {
      id: 'bp-n5-kanji',
      track: 'jlpt',
      jlptLevel: 'N5',
      category: 'kanji-reading',
      mondaiLabel: '問題 1 (漢字読み)',
      promptTemplate: 'Underline target N5 kanji in an everyday polite sentence and ask for its hiragana reading.',
      optionCount: 4,
      estimatedSeconds: 35,
      difficultyBand: 'foundation',
      distractorRules: ['Similar vowel-length trap', 'Voiced/unvoiced consonant (dakuten) trap', 'Onyomi vs Kunyomi confusion'],
      createdAt: now,
    },
    {
      id: 'bp-n4-grammar',
      track: 'jlpt',
      jlptLevel: 'N4',
      category: 'grammar-structure',
      mondaiLabel: '問題 1 (文の文法)',
      promptTemplate: 'Blank-fill sentence testing N4 conditionals (たら/ば/と/なら), giving/receiving, or passive/potential.',
      optionCount: 4,
      estimatedSeconds: 45,
      difficultyBand: 'standard',
      distractorRules: ['Incorrect verb conjugation stem', 'Particle mismatch', 'Wrong politeness register'],
      createdAt: now,
    },
    {
      id: 'bp-n3-vocab',
      track: 'jlpt',
      jlptLevel: 'N3',
      category: 'vocabulary-context',
      mondaiLabel: '問題 3 (文脈規定)',
      promptTemplate: 'Contextual blank-fill testing N3 compound verbs, adverbs, or abstract nouns.',
      optionCount: 4,
      estimatedSeconds: 50,
      difficultyBand: 'standard',
      distractorRules: ['Near-synonym collocation mismatch', 'Transitive/intransitive pair swap', 'Register mismatch'],
      createdAt: now,
    },
    {
      id: 'bp-n2-reading',
      track: 'jlpt',
      jlptLevel: 'N2',
      category: 'reading-comprehension',
      mondaiLabel: '問題 10 (内容理解・短文)',
      promptTemplate: '150-220 character workplace/editorial Japanese passage with 1 inference/author-intent MCQ.',
      optionCount: 4,
      estimatedSeconds: 120,
      difficultyBand: 'challenging',
      distractorRules: ['Scope distortion', 'Opposite causation', 'True statement unsupported by passage'],
      createdAt: now,
    },
    {
      id: 'bp-n1-grammar',
      track: 'jlpt',
      jlptLevel: 'N1',
      category: 'grammar-structure',
      mondaiLabel: '問題 5 (文の文法 1)',
      promptTemplate: 'Formal/literary N1 sentence testing classical residue grammar (ざるを得ない, を余儀なくされる, にほかならない).',
      optionCount: 4,
      estimatedSeconds: 60,
      difficultyBand: 'mastery',
      distractorRules: ['Subtle formal/informal register clash', 'Opposite modality', 'Near-homophone grammar pattern'],
      createdAt: now,
    },
    {
      id: 'bp-nat-5q-listening',
      track: 'nat_test',
      jlptLevel: '5Q',
      category: 'listening-comprehension',
      mondaiLabel: '聴解 問題 1 (課題理解)',
      promptTemplate: 'Short two-speaker daily dialogue with a clear task outcome question and audioText.',
      optionCount: 4,
      estimatedSeconds: 60,
      difficultyBand: 'foundation',
      distractorRules: ['Mentioned but cancelled option', 'Wrong time/day', 'Wrong speaker action'],
      createdAt: now,
    },
  ];

  const competitors: CompetitorProfile[] = [
    {
      id: 'comp-migii',
      name: 'Migii JLPT',
      websiteUrl: 'https://migii.net',
      focusAreas: ['Mock exams N5-N1', 'Adaptive practice', 'Daily streak & readiness'],
      publicPricingSummary: 'Freemium with Pro/Lifetime tiers',
      isActive: true,
      createdAt: now,
    },
    {
      id: 'comp-bunpro',
      name: 'Bunpro',
      websiteUrl: 'https://bunpro.jp',
      focusAreas: ['Grammar SRS', 'Detailed nuance notes', 'JLPT decks N5-N1'],
      publicPricingSummary: 'Monthly / Annual / Lifetime subscription',
      isActive: true,
      createdAt: now,
    },
    {
      id: 'comp-jlptsensei',
      name: 'JLPT Sensei',
      websiteUrl: 'https://jlptsensei.com',
      focusAreas: ['Grammar & Kanji reference lists', 'Study guides', 'Downloadable PDFs'],
      publicPricingSummary: 'Free web guides + Patreon/membership extras',
      isActive: true,
      createdAt: now,
    },
    {
      id: 'comp-examsim',
      name: 'ExamSim',
      websiteUrl: 'https://examsim.jp',
      focusAreas: ['Timed JLPT simulation', 'Sectional scoring', 'Listening drills'],
      publicPricingSummary: 'Per-pack / subscription exam access',
      isActive: true,
      createdAt: now,
    },
  ];

  const examTemplates: ExamTemplateRecord[] = (['N5', 'N4', 'N3', 'N2', 'N1'] as JLPTLevel[]).map((lvl) => ({
    id: `free-template-${lvl.toLowerCase()}`,
    track: 'jlpt',
    jlptLevel: lvl,
    title: `Fuji Free Standard ${lvl} Mock Examination (Fixed Template)`,
    isFreeImmutable: true,
    isActiveLocked: true,
    membershipTier: 'free',
    durationMinutes: lvl === 'N5' ? 45 : lvl === 'N1' ? 90 : 60,
    totalPoints: 180,
    passingScore: lvl === 'N5' ? 80 : lvl === 'N4' ? 90 : lvl === 'N3' ? 95 : lvl === 'N2' ? 90 : 100,
    version: 1,
    createdAt: now,
  }));

  return {
    research_sources: sources,
    source_permissions: permissions,
    research_jobs: [],
    research_documents: [],
    research_document_versions: [],
    extracted_content: [],
    research_findings: [],
    jlpt_topic_intelligence: [],
    jlpt_question_blueprints: blueprints,
    question_bank: [],
    question_versions: [],
    question_validations: [],
    question_review_queue: [],
    vocabulary_library: [],
    grammar_library: [],
    kanji_library: [],
    reading_library: [],
    listening_library: [],
    learning_content_versions: [],
    exam_templates: examTemplates,
    exam_template_questions: [],
    competitor_profiles: competitors,
    competitor_observations: [],
    competitor_reports: [],
    teacher_approvals: [],
    publishing_events: [],
    membership_entitlements: {
      free: {
        tier: 'free',
        allowsFixedFreeTemplates: true,
        allowsNewApprovedQuestions: false,
        allowsExpandedLibraries: false,
        allowsAdaptiveMockExams: false,
        allowsAiExplanations: false,
        allowsWeaknessRevision: false,
        monthlyAiTutorQuota: 5,
        updatedAt: now,
      },
      pro: {
        tier: 'pro',
        allowsFixedFreeTemplates: true,
        allowsNewApprovedQuestions: true,
        allowsExpandedLibraries: true,
        allowsAdaptiveMockExams: false,
        allowsAiExplanations: true,
        allowsWeaknessRevision: false,
        monthlyAiTutorQuota: 100,
        updatedAt: now,
      },
      premium: {
        tier: 'premium',
        allowsFixedFreeTemplates: true,
        allowsNewApprovedQuestions: true,
        allowsExpandedLibraries: true,
        allowsAdaptiveMockExams: true,
        allowsAiExplanations: true,
        allowsWeaknessRevision: true,
        monthlyAiTutorQuota: 1000,
        updatedAt: now,
      },
    },
    student_learning_progress: [],
    ai_usage_logs: [],
    research_audit_logs: [
      {
        id: 'audit-init-1',
        actor: 'System Architect',
        role: 'admin',
        action: 'Intelligence Store Initialized',
        entityType: 'system',
        details: 'Initialized 30-entity store with permitted sources, blueprints, and membership entitlements.',
        status: 'success',
        createdAt: now,
      },
    ],
    scheduler_config: {
      paused: false,
      dailyEnabled: true,
      weeklyEnabled: true,
      monthlyEnabled: true,
      preExamEnabled: true,
      targetExamDate: '2026-12-06',
      lastDailyRunAt: null,
      lastWeeklyRunAt: null,
      lastMonthlyRunAt: null,
      lastPreExamRunAt: null,
      monthlyBudgetUsd: 25.0,
    },
  };
}

class IntelligenceStore {
  private state: IntelligenceDatabaseState;
  private supabase: SupabaseClient | null = null;
  private initPromise: Promise<void> | null = null;
  private initialized = false;
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private syncChain: Promise<void> = Promise.resolve();
  private dirty = false;
  private cloudHydratedFrom: string | null = null;
  private lastCloudSyncAt: string | null = null;
  private lastCloudSyncError: string | null = null;

  constructor() {
    this.state = this.loadFromDisk();
    this.refreshSupabaseClient();
  }

  private refreshSupabaseClient() {
    const url = process.env.SUPABASE_URL?.trim();
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (url && key && !this.supabase) {
      this.supabase = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    } else if ((!url || !key) && this.supabase) {
      this.supabase = null;
    }
  }

  public isSupabaseConfigured(): boolean {
    this.refreshSupabaseClient();
    return this.supabase !== null;
  }

  public isCloudflareD1Configured(): boolean {
    return isCloudflareD1Configured();
  }

  public isCloudflareKvConfigured(): boolean {
    return isCloudflareKvConfigured();
  }

  public getActiveStorageBackend(): ActiveStorageBackend {
    const d1 = this.isCloudflareD1Configured();
    const kv = this.isCloudflareKvConfigured();
    if (d1 && kv) return 'cloudflare-d1+kv';
    if (d1) return 'cloudflare-d1';
    if (kv) return 'cloudflare-kv';
    if (this.isSupabaseConfigured()) return 'supabase';
    return 'local-json';
  }

  public getStorageStatus(): StorageStatus {
    return {
      supabaseConfigured: this.isSupabaseConfigured(),
      cloudflareD1Configured: this.isCloudflareD1Configured(),
      cloudflareKvConfigured: this.isCloudflareKvConfigured(),
      activeStorageBackend: this.getActiveStorageBackend(),
      cloudHydratedFrom: this.cloudHydratedFrom,
      lastCloudSyncAt: this.lastCloudSyncAt,
      lastCloudSyncError: this.lastCloudSyncError,
    };
  }

  public getSupabaseClient(): SupabaseClient | null {
    this.refreshSupabaseClient();
    return this.supabase;
  }

  public async initialize(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this.doInitialize()
      .then(() => {
        this.initialized = true;
      })
      .finally(() => {
        if (!this.initialized) {
          this.initPromise = null;
        }
      });

    return this.initPromise;
  }

  private async doInitialize(): Promise<void> {
    this.refreshSupabaseClient();
    const d1Configured = this.isCloudflareD1Configured();
    const kvConfigured = this.isCloudflareKvConfigured();

    if (!d1Configured && !kvConfigured) {
      this.cloudHydratedFrom = this.isSupabaseConfigured() ? 'supabase+local-json' : 'local-json';
      return;
    }

    try {
      if (d1Configured) {
        await this.ensureD1Schema();

        const countRes = await batchCloudflareD1([
          { sql: 'SELECT COUNT(*) AS cnt FROM research_sources' },
          { sql: 'SELECT COUNT(*) AS cnt FROM question_bank' },
          { sql: 'SELECT COUNT(*) AS cnt FROM research_audit_logs' },
          { sql: 'SELECT COUNT(*) AS cnt FROM research_jobs' },
        ]);

        const sourcesCnt = Number(countRes[0]?.results?.[0]?.cnt ?? 0);
        const questionsCnt = Number(countRes[1]?.results?.[0]?.cnt ?? 0);
        const auditsCnt = Number(countRes[2]?.results?.[0]?.cnt ?? 0);
        const jobsCnt = Number(countRes[3]?.results?.[0]?.cnt ?? 0);

        if (sourcesCnt > 0 || questionsCnt > 0 || auditsCnt > 0 || jobsCnt > 0) {
          const d1State = await this.hydrateFromD1();
          this.state = d1State;
          this.saveToDisk(this.state);
          this.cloudHydratedFrom = 'cloudflare-d1';
          this.lastCloudSyncAt = new Date().toISOString();
          this.lastCloudSyncError = null;

          if (kvConfigured) {
            try {
              const existingKv = await kvGetJson<Partial<IntelligenceDatabaseState>>(KV_STATE_KEY);
              if (this.isKvOutOfSyncWithD1(existingKv, this.state)) {
                await kvPutJson(KV_STATE_KEY, this.state);
                this.lastCloudSyncAt = new Date().toISOString();
              }
            } catch (kvErr) {
              const kvMsg = kvErr instanceof Error ? kvErr.message : String(kvErr);
              this.lastCloudSyncError = `KV: ${kvMsg}`;
              console.warn('[IntelligenceStore] KV backfill/sync during D1 initialization failed:', kvMsg);
            }
          }
          return;
        }

        // D1 tables exist but are empty -> check KV snapshot first, else seed from local state
        let seededFromKv = false;
        if (kvConfigured) {
          const kvSnapshot = await kvGetJson<Partial<IntelligenceDatabaseState>>(KV_STATE_KEY).catch(() => null);
          if (kvSnapshot && Array.isArray(kvSnapshot.research_sources) && kvSnapshot.research_sources.length > 0) {
            const localIsFreshOnly =
              this.state.research_jobs.length === 0 &&
              this.state.question_bank.length === 0 &&
              this.state.research_documents.length === 0;
            const kvHasData =
              (kvSnapshot.research_jobs?.length ?? 0) > 0 ||
              (kvSnapshot.question_bank?.length ?? 0) > 0 ||
              (kvSnapshot.research_documents?.length ?? 0) > 0;
            if (localIsFreshOnly || kvHasData) {
              const seed = createInitialSeed();
              this.state = {
                ...seed,
                ...kvSnapshot,
                membership_entitlements: {
                  ...seed.membership_entitlements,
                  ...(kvSnapshot.membership_entitlements || {}),
                },
                scheduler_config: {
                  ...seed.scheduler_config,
                  ...(kvSnapshot.scheduler_config || {}),
                },
              };
              this.saveToDisk(this.state);
              seededFromKv = true;
            }
          }
        }

        await this.syncAllToCloud(this.state);
        this.cloudHydratedFrom = seededFromKv ? 'cloudflare-kv->d1' : 'local-seed->d1';
        return;
      }

      // Workers KV only (no D1)
      if (kvConfigured) {
        const kvSnapshot = await kvGetJson<Partial<IntelligenceDatabaseState>>(KV_STATE_KEY).catch(() => null);
        if (kvSnapshot && Array.isArray(kvSnapshot.research_sources) && kvSnapshot.research_sources.length > 0) {
          const seed = createInitialSeed();
          this.state = {
            ...seed,
            ...kvSnapshot,
            membership_entitlements: {
              ...seed.membership_entitlements,
              ...(kvSnapshot.membership_entitlements || {}),
            },
            scheduler_config: {
              ...seed.scheduler_config,
              ...(kvSnapshot.scheduler_config || {}),
            },
          };
          this.saveToDisk(this.state);
          this.cloudHydratedFrom = 'cloudflare-kv';
          this.lastCloudSyncAt = new Date().toISOString();
          this.lastCloudSyncError = null;
        } else {
          await this.syncAllToCloud(this.state);
          this.cloudHydratedFrom = 'local-seed->kv';
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.lastCloudSyncError = message;
      this.cloudHydratedFrom = 'local-json-fallback';
      console.warn('[IntelligenceStore] Cloud initialization fallback to local JSON:', message);
    }
  }

  private isKvOutOfSyncWithD1(
    kv: Partial<IntelligenceDatabaseState> | null | undefined,
    d1: IntelligenceDatabaseState
  ): boolean {
    if (!kv || typeof kv !== 'object') return true;

    const arrayKeys: Array<
      Exclude<keyof IntelligenceDatabaseState, 'membership_entitlements' | 'scheduler_config'>
    > = [
      'research_sources',
      'source_permissions',
      'research_jobs',
      'research_documents',
      'research_document_versions',
      'extracted_content',
      'research_findings',
      'jlpt_topic_intelligence',
      'jlpt_question_blueprints',
      'question_bank',
      'question_versions',
      'question_validations',
      'question_review_queue',
      'vocabulary_library',
      'grammar_library',
      'kanji_library',
      'reading_library',
      'listening_library',
      'learning_content_versions',
      'exam_templates',
      'exam_template_questions',
      'competitor_profiles',
      'competitor_observations',
      'competitor_reports',
      'teacher_approvals',
      'publishing_events',
      'student_learning_progress',
      'ai_usage_logs',
      'research_audit_logs',
    ];

    for (const key of arrayKeys) {
      const kvArr = kv[key];
      const d1Arr = d1[key];
      if (!Array.isArray(kvArr) || kvArr.length !== d1Arr.length) {
        return true;
      }
    }

    const stampsMatch = (
      d1Items: Array<{ id: string }>,
      kvItems: Array<{ id: string }>,
      getStamp: (item: any) => string
    ): boolean => {
      if (d1Items.length !== kvItems.length) return false;
      const kvMap = new Map<string, string>();
      for (const item of kvItems) {
        kvMap.set(item.id, getStamp(item));
      }
      for (const item of d1Items) {
        if (kvMap.get(item.id) !== getStamp(item)) return false;
      }
      return true;
    };

    if (
      !stampsMatch(
        d1.question_bank,
        kv.question_bank || [],
        (q) => `${q.updatedAt || ''}|${q.approvalStatus || ''}|${q.validationStatus || ''}|${q.version ?? 1}`
      )
    ) {
      return true;
    }

    if (
      !stampsMatch(
        d1.research_jobs,
        kv.research_jobs || [],
        (j) => `${j.status || ''}|${j.completedAt || ''}|${j.questionsDrafted ?? 0}`
      )
    ) {
      return true;
    }

    if (
      !stampsMatch(
        d1.research_sources,
        kv.research_sources || [],
        (s) => `${s.url || ''}|${s.isActive ? 1 : 0}|${s.updatedAt || ''}`
      )
    ) {
      return true;
    }

    if (
      !stampsMatch(
        d1.research_documents,
        kv.research_documents || [],
        (d) => `${d.checksumSha256 || ''}|${d.processingStatus || ''}|${d.currentVersion ?? 1}`
      )
    ) {
      return true;
    }

    const kvSched = kv.scheduler_config;
    const d1Sched = d1.scheduler_config;
    if (
      !kvSched ||
      kvSched.paused !== d1Sched.paused ||
      kvSched.dailyEnabled !== d1Sched.dailyEnabled ||
      kvSched.weeklyEnabled !== d1Sched.weeklyEnabled ||
      kvSched.monthlyEnabled !== d1Sched.monthlyEnabled ||
      kvSched.preExamEnabled !== d1Sched.preExamEnabled ||
      kvSched.targetExamDate !== d1Sched.targetExamDate ||
      kvSched.lastDailyRunAt !== d1Sched.lastDailyRunAt ||
      kvSched.lastWeeklyRunAt !== d1Sched.lastWeeklyRunAt ||
      kvSched.lastMonthlyRunAt !== d1Sched.lastMonthlyRunAt ||
      kvSched.lastPreExamRunAt !== d1Sched.lastPreExamRunAt ||
      kvSched.monthlyBudgetUsd !== d1Sched.monthlyBudgetUsd
    ) {
      return true;
    }

    for (const tier of ['free', 'pro', 'premium'] as MembershipTier[]) {
      const kvEnt = kv.membership_entitlements?.[tier];
      const d1Ent = d1.membership_entitlements[tier];
      if (
        !kvEnt ||
        kvEnt.updatedAt !== d1Ent.updatedAt ||
        kvEnt.monthlyAiTutorQuota !== d1Ent.monthlyAiTutorQuota ||
        kvEnt.allowsNewApprovedQuestions !== d1Ent.allowsNewApprovedQuestions
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Symmetrically resets prior synthetic acceptance-test question artifacts (and any stale
   * running acceptance-test jobs) across in-memory state, local JSON, and Cloudflare D1
   * while preserving `research_documents` (for checksum dedup) and real curriculum/user data.
   */
  public async resetSyntheticAcceptanceTestArtifacts(
    triggeredByPrefixes: string[] = ['acceptance-test']
  ): Promise<{ removedQuestions: number; removedValidations: number; removedStaleJobs: number }> {
    const matchesPrefix = (triggeredBy: string | undefined) =>
      Boolean(triggeredBy && triggeredByPrefixes.some((p) => triggeredBy.startsWith(p)));

    const priorTestJobIds = new Set(
      this.state.research_jobs.filter((j) => matchesPrefix(j.triggeredBy)).map((j) => j.id)
    );
    const staleRunningJobIds = this.state.research_jobs
      .filter((j) => matchesPrefix(j.triggeredBy) && j.status === 'running')
      .map((j) => j.id);

    const staleQuestionIds = new Set(
      this.state.question_bank
        .filter((q) => q.jobId && priorTestJobIds.has(q.jobId))
        .map((q) => q.id)
    );

    const staleInvalidValidationIds = new Set(
      this.state.question_validations
        .filter((v) => v.questionId === 'TEST-INVALID-1' || staleQuestionIds.has(v.questionId))
        .map((v) => v.id)
    );

    if (staleQuestionIds.size > 0) {
      this.state.question_bank = this.state.question_bank.filter((q) => !staleQuestionIds.has(q.id));
      this.state.question_versions = this.state.question_versions.filter(
        (qv) => !staleQuestionIds.has(qv.questionId)
      );
      this.state.question_review_queue = this.state.question_review_queue.filter(
        (rq) => !staleQuestionIds.has(rq.questionId)
      );
      this.state.teacher_approvals = this.state.teacher_approvals.filter(
        (ta) => !staleQuestionIds.has(ta.questionId)
      );
      this.state.exam_template_questions = this.state.exam_template_questions.filter(
        (etq) => !staleQuestionIds.has(etq.questionId)
      );
      this.state.publishing_events = this.state.publishing_events.filter(
        (pe) => !(pe.entityType === 'question_bank' && staleQuestionIds.has(pe.entityId))
      );
    }

    if (staleInvalidValidationIds.size > 0) {
      this.state.question_validations = this.state.question_validations.filter(
        (v) => !staleInvalidValidationIds.has(v.id)
      );
    }

    if (staleRunningJobIds.length > 0) {
      const staleRunningSet = new Set(staleRunningJobIds);
      this.state.research_jobs = this.state.research_jobs.filter((j) => !staleRunningSet.has(j.id));
      for (const doc of this.state.research_documents) {
        if (doc.jobId && staleRunningSet.has(doc.jobId)) doc.jobId = undefined;
      }
      for (const f of this.state.research_findings) {
        if (f.jobId && staleRunningSet.has(f.jobId)) f.jobId = undefined;
      }
      for (const u of this.state.ai_usage_logs) {
        if (u.jobId && staleRunningSet.has(u.jobId)) u.jobId = undefined;
      }
    }

    this.saveToDisk(this.state);

    if (this.isCloudflareD1Configured()) {
      const deleteStmts: D1Statement[] = [];
      const chunkIds = (ids: string[], size = 20): string[][] => {
        const chunks: string[][] = [];
        for (let i = 0; i < ids.length; i += size) {
          chunks.push(ids.slice(i, i + size));
        }
        return chunks;
      };

      const qIds = Array.from(staleQuestionIds);
      for (const chunk of chunkIds(qIds)) {
        const placeholders = chunk.map(() => '?').join(', ');
        deleteStmts.push({
          sql: `DELETE FROM exam_template_questions WHERE question_id IN (${placeholders})`,
          params: chunk,
        });
        deleteStmts.push({
          sql: `DELETE FROM question_versions WHERE question_id IN (${placeholders})`,
          params: chunk,
        });
        deleteStmts.push({
          sql: `DELETE FROM question_review_queue WHERE question_id IN (${placeholders})`,
          params: chunk,
        });
        deleteStmts.push({
          sql: `DELETE FROM teacher_approvals WHERE question_id IN (${placeholders})`,
          params: chunk,
        });
        deleteStmts.push({
          sql: `DELETE FROM publishing_events WHERE entity_type = 'question_bank' AND entity_id IN (${placeholders})`,
          params: chunk,
        });
        deleteStmts.push({
          sql: `DELETE FROM question_validations WHERE question_id IN (${placeholders})`,
          params: chunk,
        });
        deleteStmts.push({
          sql: `DELETE FROM question_bank WHERE id IN (${placeholders})`,
          params: chunk,
        });
      }

      deleteStmts.push({
        sql: "DELETE FROM question_validations WHERE question_id = 'TEST-INVALID-1'",
      });

      for (const chunk of chunkIds(staleRunningJobIds)) {
        const placeholders = chunk.map(() => '?').join(', ');
        deleteStmts.push({
          sql: `DELETE FROM research_jobs WHERE id IN (${placeholders})`,
          params: chunk,
        });
      }

      if (deleteStmts.length > 0) {
        await batchCloudflareD1(deleteStmts);
      }
    }

    return {
      removedQuestions: staleQuestionIds.size,
      removedValidations: staleInvalidValidationIds.size,
      removedStaleJobs: staleRunningJobIds.length,
    };
  }

  private async ensureD1Schema(): Promise<void> {
    const existingRes = await queryCloudflareD1(
      "SELECT name FROM sqlite_master WHERE type='table'"
    );
    const existingTables = new Set(
      (existingRes?.result?.[0]?.results || []).map((r) => String(r.name))
    );

    const missing = REQUIRED_D1_TABLES.filter((t) => !existingTables.has(t));
    if (missing.length === 0) return;

    const migrationPath = resolveMigrationPath();
    const sqlText = fs.readFileSync(migrationPath, 'utf8');
    const statements = splitSqlStatements(sqlText).map((sql) => ({ sql }));
    if (statements.length > 0) {
      await batchCloudflareD1(statements);
      console.log(`[IntelligenceStore] Applied D1 migration (${statements.length} statements).`);
    }
  }

  private async hydrateFromD1(): Promise<IntelligenceDatabaseState> {
    const seed = createInitialSeed();

    const queries: Array<{ key: string; sql: string }> = [
      { key: 'research_sources', sql: 'SELECT * FROM research_sources ORDER BY created_at ASC' },
      { key: 'source_permissions', sql: 'SELECT * FROM source_permissions ORDER BY verified_at ASC' },
      { key: 'research_jobs', sql: 'SELECT * FROM research_jobs ORDER BY created_at DESC' },
      { key: 'research_documents', sql: 'SELECT * FROM research_documents ORDER BY created_at DESC' },
      { key: 'research_document_versions', sql: 'SELECT * FROM research_document_versions ORDER BY created_at DESC' },
      { key: 'extracted_content', sql: 'SELECT * FROM extracted_content ORDER BY created_at DESC' },
      { key: 'research_findings', sql: 'SELECT * FROM research_findings ORDER BY created_at DESC' },
      { key: 'jlpt_topic_intelligence', sql: 'SELECT * FROM jlpt_topic_intelligence ORDER BY updated_at DESC' },
      { key: 'jlpt_question_blueprints', sql: 'SELECT * FROM jlpt_question_blueprints ORDER BY created_at ASC' },
      { key: 'question_bank', sql: 'SELECT * FROM question_bank ORDER BY created_at DESC' },
      { key: 'question_versions', sql: 'SELECT * FROM question_versions ORDER BY created_at DESC' },
      { key: 'question_validations', sql: 'SELECT * FROM question_validations ORDER BY created_at DESC' },
      { key: 'question_review_queue', sql: 'SELECT * FROM question_review_queue ORDER BY created_at DESC' },
      { key: 'vocabulary_library', sql: 'SELECT * FROM vocabulary_library ORDER BY created_at DESC' },
      { key: 'grammar_library', sql: 'SELECT * FROM grammar_library ORDER BY created_at DESC' },
      { key: 'kanji_library', sql: 'SELECT * FROM kanji_library ORDER BY created_at DESC' },
      { key: 'reading_library', sql: 'SELECT * FROM reading_library ORDER BY created_at DESC' },
      { key: 'listening_library', sql: 'SELECT * FROM listening_library ORDER BY created_at DESC' },
      { key: 'learning_content_versions', sql: 'SELECT * FROM learning_content_versions ORDER BY created_at DESC' },
      { key: 'exam_templates', sql: 'SELECT * FROM exam_templates ORDER BY created_at ASC' },
      { key: 'exam_template_questions', sql: 'SELECT * FROM exam_template_questions ORDER BY sort_order ASC' },
      { key: 'competitor_profiles', sql: 'SELECT * FROM competitor_profiles ORDER BY created_at ASC' },
      { key: 'competitor_observations', sql: 'SELECT * FROM competitor_observations ORDER BY observed_at DESC' },
      { key: 'competitor_reports', sql: 'SELECT * FROM competitor_reports ORDER BY created_at DESC' },
      { key: 'teacher_approvals', sql: 'SELECT * FROM teacher_approvals ORDER BY created_at DESC' },
      { key: 'publishing_events', sql: 'SELECT * FROM publishing_events ORDER BY published_at DESC' },
      { key: 'membership_entitlements', sql: 'SELECT * FROM membership_entitlements' },
      { key: 'student_learning_progress', sql: 'SELECT * FROM student_learning_progress ORDER BY updated_at DESC' },
      { key: 'ai_usage_logs', sql: 'SELECT * FROM ai_usage_logs ORDER BY created_at DESC LIMIT 500' },
      { key: 'research_audit_logs', sql: 'SELECT * FROM research_audit_logs ORDER BY created_at DESC LIMIT 500' },
      { key: 'scheduler_config', sql: "SELECT * FROM scheduler_config WHERE id = 'default' LIMIT 1" },
    ];

    const results = await batchCloudflareD1(queries.map((q) => ({ sql: q.sql })));
    const rowsByTable = new Map<string, Array<Record<string, any>>>();
    queries.forEach((q, idx) => {
      rowsByTable.set(q.key, results[idx]?.results || []);
    });

    const entitlements: Record<MembershipTier, MembershipEntitlement> = {
      ...seed.membership_entitlements,
    };
    for (const r of rowsByTable.get('membership_entitlements') || []) {
      const tier = r.tier as MembershipTier;
      if (tier === 'free' || tier === 'pro' || tier === 'premium') {
        entitlements[tier] = {
          tier,
          allowsFixedFreeTemplates: toBool(r.allows_fixed_free_templates, true),
          allowsNewApprovedQuestions: toBool(r.allows_new_approved_questions, false),
          allowsExpandedLibraries: toBool(r.allows_expanded_libraries, false),
          allowsAdaptiveMockExams: toBool(r.allows_adaptive_mock_exams, false),
          allowsAiExplanations: toBool(r.allows_ai_explanations, false),
          allowsWeaknessRevision: toBool(r.allows_weakness_revision, false),
          monthlyAiTutorQuota: Number(r.monthly_ai_tutor_quota ?? 5),
          updatedAt: String(r.updated_at || new Date().toISOString()),
        };
      }
    }

    const schedRow = (rowsByTable.get('scheduler_config') || [])[0];
    const schedulerConfig: SchedulerConfig = schedRow
      ? {
          paused: toBool(schedRow.paused, false),
          dailyEnabled: toBool(schedRow.daily_enabled, true),
          weeklyEnabled: toBool(schedRow.weekly_enabled, true),
          monthlyEnabled: toBool(schedRow.monthly_enabled, true),
          preExamEnabled: toBool(schedRow.pre_exam_enabled, true),
          targetExamDate: String(schedRow.target_exam_date || seed.scheduler_config.targetExamDate),
          lastDailyRunAt: schedRow.last_daily_run_at ?? null,
          lastWeeklyRunAt: schedRow.last_weekly_run_at ?? null,
          lastMonthlyRunAt: schedRow.last_monthly_run_at ?? null,
          lastPreExamRunAt: schedRow.last_pre_exam_run_at ?? null,
          monthlyBudgetUsd: Number(schedRow.monthly_budget_usd ?? 25.0),
        }
      : seed.scheduler_config;

    const rawSources = rowsByTable.get('research_sources') || [];
    const rawPerms = rowsByTable.get('source_permissions') || [];
    const rawBlueprints = rowsByTable.get('jlpt_question_blueprints') || [];
    const rawTemplates = rowsByTable.get('exam_templates') || [];
    const rawCompetitors = rowsByTable.get('competitor_profiles') || [];
    const rawAudits = rowsByTable.get('research_audit_logs') || [];

    return {
      research_sources:
        rawSources.length > 0
          ? rawSources.map((r) => ({
              id: String(r.id),
              sourceName: String(r.source_name),
              url: String(r.url),
              allowedDomain: String(r.allowed_domain),
              sourceCategory: r.source_category,
              permissionStatus: r.permission_status,
              copyrightLicense: String(r.copyright_license),
              allowedUsage: String(r.allowed_usage),
              lastCheckedAt: r.last_checked_at ?? null,
              lastModifiedAt: r.last_modified_at ?? null,
              reliabilityScore: Number(r.reliability_score ?? 0.9),
              monitoringFrequency: r.monitoring_frequency,
              isActive: toBool(r.is_active, true),
              createdAt: String(r.created_at),
              updatedAt: String(r.updated_at),
            }))
          : seed.research_sources,
      source_permissions:
        rawPerms.length > 0
          ? rawPerms.map((r) => ({
              id: String(r.id),
              sourceId: String(r.source_id),
              robotsTxtAllowed: toBool(r.robots_txt_allowed, true),
              allowsPdfDownload: toBool(r.allows_pdf_download, false),
              allowsTextExtraction: toBool(r.allows_text_extraction, true),
              allowsDerivativeQuestions: toBool(r.allows_derivative_questions, true),
              attributionRequired: toBool(r.attribution_required, true),
              attributionText: r.attribution_text ?? undefined,
              verifiedBy: String(r.verified_by || 'system_architect'),
              verifiedAt: String(r.verified_at),
            }))
          : seed.source_permissions,
      research_jobs: (rowsByTable.get('research_jobs') || []).map((r) => ({
        id: String(r.id),
        jobType: r.job_type,
        targetLevel: r.target_level,
        status: r.status,
        currentAgent: r.current_agent ?? null,
        retryCount: Number(r.retry_count ?? 0),
        maxRetries: Number(r.max_retries ?? 3),
        sourcesChecked: Number(r.sources_checked ?? 0),
        documentsDiscovered: Number(r.documents_discovered ?? 0),
        documentsProcessed: Number(r.documents_processed ?? 0),
        findingsGenerated: Number(r.findings_generated ?? 0),
        questionsDrafted: Number(r.questions_drafted ?? 0),
        questionsValidated: Number(r.questions_validated ?? 0),
        questionsRejected: Number(r.questions_rejected ?? 0),
        estimatedCostUsd: Number(r.estimated_cost_usd ?? 0),
        errorMessage: r.error_message ?? undefined,
        triggeredBy: String(r.triggered_by || 'scheduler'),
        startedAt: r.started_at ?? null,
        completedAt: r.completed_at ?? null,
        createdAt: String(r.created_at),
      })),
      research_documents: (rowsByTable.get('research_documents') || []).map((r) => ({
        id: String(r.id),
        sourceId: String(r.source_id),
        jobId: r.job_id ?? undefined,
        title: String(r.title),
        sourceUrl: String(r.source_url),
        documentType: r.document_type,
        licenseInfo: String(r.license_info),
        checksumSha256: String(r.checksum_sha256),
        rawText: String(r.raw_text),
        storagePath: r.storage_path ?? undefined,
        publicationDate: r.publication_date ?? undefined,
        currentVersion: Number(r.current_version ?? 1),
        processingStatus: r.processing_status,
        contentCategories: safeJsonParse<string[]>(r.content_categories, []),
        extractedAt: r.extracted_at ?? undefined,
        createdAt: String(r.created_at),
      })),
      research_document_versions: (rowsByTable.get('research_document_versions') || []).map((r) => ({
        id: String(r.id),
        documentId: String(r.document_id),
        versionNumber: Number(r.version_number),
        checksumSha256: String(r.checksum_sha256),
        diffSummary: String(r.diff_summary || ''),
        createdAt: String(r.created_at),
      })),
      extracted_content: (rowsByTable.get('extracted_content') || []).map((r) => ({
        id: String(r.id),
        documentId: String(r.document_id),
        jlptLevel: r.jlpt_level,
        contentType: r.content_type,
        structuredPayload: safeJsonParse<Record<string, any>>(r.structured_payload, {}),
        extractionMethod: String(r.extraction_method),
        ocrUsed: toBool(r.ocr_used, false),
        confidenceScore: Number(r.confidence_score ?? 0.9),
        createdAt: String(r.created_at),
      })),
      research_findings: (rowsByTable.get('research_findings') || []).map((r) => ({
        id: String(r.id),
        jobId: r.job_id ?? undefined,
        documentId: r.document_id ?? undefined,
        jlptLevel: r.jlpt_level,
        findingType: r.finding_type,
        title: String(r.title),
        summary: String(r.summary),
        evidenceType: r.evidence_type,
        sourceUrl: r.source_url ?? undefined,
        metadata: r.metadata ? safeJsonParse<Record<string, any>>(r.metadata, {}) : undefined,
        createdAt: String(r.created_at),
      })),
      jlpt_topic_intelligence: (rowsByTable.get('jlpt_topic_intelligence') || []).map((r) => ({
        id: String(r.id),
        track: r.track,
        jlptLevel: r.jlpt_level,
        topicCategory: String(r.topic_category),
        topicName: String(r.topic_name),
        observedDocumentCount: Number(r.observed_document_count ?? 0),
        currentAcademyCoverage: Number(r.current_academy_coverage ?? 0),
        coverageGapScore: Number(r.coverage_gap_score ?? 0),
        difficultyRating: String(r.difficulty_rating || 'standard'),
        avgSolvingSeconds: Number(r.avg_solving_seconds ?? 60),
        distractorPatterns: safeJsonParse<string[]>(r.distractor_patterns, []),
        contextualNotes: String(r.contextual_notes || ''),
        isAiEstimate: toBool(r.is_ai_estimate, false),
        updatedAt: String(r.updated_at),
      })),
      jlpt_question_blueprints:
        rawBlueprints.length > 0
          ? rawBlueprints.map((r) => ({
              id: String(r.id),
              track: r.track,
              jlptLevel: r.jlpt_level,
              category: String(r.category),
              mondaiLabel: String(r.mondai_label),
              promptTemplate: String(r.prompt_template),
              optionCount: Number(r.option_count ?? 4),
              estimatedSeconds: Number(r.estimated_seconds ?? 45),
              difficultyBand: r.difficulty_band,
              distractorRules: safeJsonParse<string[]>(r.distractor_rules, []),
              createdAt: String(r.created_at),
            }))
          : seed.jlpt_question_blueprints,
      question_bank: (rowsByTable.get('question_bank') || []).map((r) => ({
        id: String(r.id),
        jobId: r.job_id ?? undefined,
        blueprintId: r.blueprint_id ?? undefined,
        track: r.track,
        jlptLevel: r.jlpt_level,
        category: String(r.category),
        mondaiLabel: String(r.mondai_label),
        difficulty: r.difficulty,
        prompt: String(r.prompt),
        promptFurigana: r.prompt_furigana ?? undefined,
        readingPassage: r.reading_passage ?? undefined,
        listeningScript: r.listening_script ?? undefined,
        audioText: r.audio_text ?? undefined,
        audioStoragePath: r.audio_storage_path ?? undefined,
        options: safeJsonParse<string[]>(r.options, []),
        correctIndex: Number(r.correct_index ?? 0),
        explanation: String(r.explanation),
        incorrectOptionExplanations: safeJsonParse<string[]>(r.incorrect_option_explanations, []),
        vocabularyMappings: safeJsonParse<string[]>(r.vocabulary_mappings, []),
        grammarMappings: safeJsonParse<string[]>(r.grammar_mappings, []),
        kanjiMappings: safeJsonParse<string[]>(r.kanji_mappings, []),
        sourceReferences: safeJsonParse(r.source_references, []),
        generationModel: String(r.generation_model),
        generatedAt: String(r.generated_at),
        validationStatus: r.validation_status,
        approvalStatus: r.approval_status,
        membershipTier: r.membership_tier,
        version: Number(r.version ?? 1),
        publishedAt: r.published_at ?? undefined,
        researchData: r.research_data ? safeJsonParse<Record<string, any>>(r.research_data, {}) : undefined,
        tags: safeJsonParse<string[]>(r.tags, []),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
      question_versions: (rowsByTable.get('question_versions') || []).map((r) => ({
        id: String(r.id),
        questionId: String(r.question_id),
        versionNumber: Number(r.version_number),
        snapshot: safeJsonParse(r.snapshot, {}),
        changedBy: String(r.changed_by),
        changeReason: String(r.change_reason || ''),
        createdAt: String(r.created_at),
      })),
      question_validations: (rowsByTable.get('question_validations') || []).map((r) => ({
        id: String(r.id),
        questionId: String(r.question_id),
        validatorModel: String(r.validator_model),
        grammarOk: toBool(r.grammar_ok, false),
        vocabOk: toBool(r.vocab_ok, false),
        kanjiReadingsOk: toBool(r.kanji_readings_ok, false),
        hiraganaKatakanaOk: toBool(r.hiragana_katakana_ok, false),
        naturalnessScore: Number(r.naturalness_score ?? 0),
        answerUnambiguous: toBool(r.answer_unambiguous, false),
        distractorQualityScore: Number(r.distractor_quality_score ?? 0),
        explanationAccurate: toBool(r.explanation_accurate, false),
        jlptLevelSuitable: toBool(r.jlpt_level_suitable, false),
        duplicateSimilarity: Number(r.duplicate_similarity ?? 0),
        copyrightSimilarity: Number(r.copyright_similarity ?? 0),
        overallConfidence: Number(r.overall_confidence ?? 0),
        passed: toBool(r.passed, false),
        issues: safeJsonParse<string[]>(r.issues, []),
        createdAt: String(r.created_at),
      })),
      question_review_queue: (rowsByTable.get('question_review_queue') || []).map((r) => ({
        id: String(r.id),
        questionId: String(r.question_id),
        assignedTeacherEmail: r.assigned_teacher_email ?? undefined,
        priority: r.priority,
        status: r.status,
        validationWarnings: safeJsonParse<string[]>(r.validation_warnings, []),
        duplicateWarnings: safeJsonParse<string[]>(r.duplicate_warnings, []),
        createdAt: String(r.created_at),
        updatedAt: String(r.updated_at),
      })),
      vocabulary_library: (rowsByTable.get('vocabulary_library') || []).map((r) => ({
        id: String(r.id),
        jlptLevel: r.jlpt_level,
        term: String(r.term),
        reading: String(r.reading),
        romaji: r.romaji ?? undefined,
        meaning: String(r.meaning),
        pitchAccent: r.pitch_accent ?? undefined,
        partOfSpeech: r.part_of_speech ?? undefined,
        exampleJp: r.example_jp ?? undefined,
        exampleEn: r.example_en ?? undefined,
        sourceDocumentId: r.source_document_id ?? undefined,
        approvalStatus: r.approval_status,
        membershipTier: r.membership_tier,
        version: Number(r.version ?? 1),
        createdAt: String(r.created_at),
      })),
      grammar_library: (rowsByTable.get('grammar_library') || []).map((r) => ({
        id: String(r.id),
        jlptLevel: r.jlpt_level,
        pattern: String(r.pattern),
        reading: r.reading ?? undefined,
        meaning: String(r.meaning),
        structure: String(r.structure),
        nuance: r.nuance ?? undefined,
        formationRules: safeJsonParse<string[]>(r.formation_rules, []),
        exampleJp: r.example_jp ?? undefined,
        exampleEn: r.example_en ?? undefined,
        sourceDocumentId: r.source_document_id ?? undefined,
        approvalStatus: r.approval_status,
        membershipTier: r.membership_tier,
        version: Number(r.version ?? 1),
        createdAt: String(r.created_at),
      })),
      kanji_library: (rowsByTable.get('kanji_library') || []).map((r) => ({
        id: String(r.id),
        jlptLevel: r.jlpt_level,
        kanji: String(r.kanji),
        onyomi: r.onyomi ?? undefined,
        kunyomi: r.kunyomi ?? undefined,
        meaning: String(r.meaning),
        strokes: r.strokes !== null && r.strokes !== undefined ? Number(r.strokes) : undefined,
        radical: r.radical ?? undefined,
        examples: safeJsonParse(r.examples, []),
        sourceDocumentId: r.source_document_id ?? undefined,
        approvalStatus: r.approval_status,
        membershipTier: r.membership_tier,
        version: Number(r.version ?? 1),
        createdAt: String(r.created_at),
      })),
      reading_library: (rowsByTable.get('reading_library') || []).map((r) => ({
        id: String(r.id),
        jlptLevel: r.jlpt_level,
        title: String(r.title),
        passageJp: String(r.passage_jp),
        passageEn: r.passage_en ?? undefined,
        wordCount: Number(r.word_count ?? 0),
        sourceDocumentId: r.source_document_id ?? undefined,
        approvalStatus: r.approval_status,
        membershipTier: r.membership_tier,
        version: Number(r.version ?? 1),
        createdAt: String(r.created_at),
      })),
      listening_library: (rowsByTable.get('listening_library') || []).map((r) => ({
        id: String(r.id),
        jlptLevel: r.jlpt_level,
        title: String(r.title),
        scriptJp: String(r.script_jp),
        audioText: String(r.audio_text),
        audioStoragePath: r.audio_storage_path ?? undefined,
        speakers: safeJsonParse<string[]>(r.speakers, []),
        sourceDocumentId: r.source_document_id ?? undefined,
        approvalStatus: r.approval_status,
        membershipTier: r.membership_tier,
        version: Number(r.version ?? 1),
        createdAt: String(r.created_at),
      })),
      learning_content_versions: (rowsByTable.get('learning_content_versions') || []).map((r) => ({
        id: String(r.id),
        contentTable: String(r.content_table),
        contentId: String(r.content_id),
        versionNumber: Number(r.version_number),
        changedBy: String(r.changed_by),
        snapshot: safeJsonParse(r.snapshot, {}),
        createdAt: String(r.created_at),
      })),
      exam_templates:
        rawTemplates.length > 0
          ? rawTemplates.map((r) => ({
              id: String(r.id),
              track: r.track,
              jlptLevel: r.jlpt_level,
              title: String(r.title),
              isFreeImmutable: toBool(r.is_free_immutable, false),
              isActiveLocked: toBool(r.is_active_locked, false),
              membershipTier: r.membership_tier,
              durationMinutes: Number(r.duration_minutes ?? 60),
              totalPoints: Number(r.total_points ?? 180),
              passingScore: Number(r.passing_score ?? 95),
              version: Number(r.version ?? 1),
              createdAt: String(r.created_at),
            }))
          : seed.exam_templates,
      exam_template_questions: (rowsByTable.get('exam_template_questions') || []).map((r) => ({
        id: String(r.id),
        templateId: String(r.template_id),
        questionId: String(r.question_id),
        sectionId: String(r.section_id),
        sortOrder: Number(r.sort_order ?? 0),
      })),
      competitor_profiles:
        rawCompetitors.length > 0
          ? rawCompetitors.map((r) => ({
              id: String(r.id),
              name: String(r.name),
              websiteUrl: String(r.website_url),
              focusAreas: safeJsonParse<string[]>(r.focus_areas, []),
              publicPricingSummary: String(r.public_pricing_summary || ''),
              isActive: toBool(r.is_active, true),
              createdAt: String(r.created_at),
            }))
          : seed.competitor_profiles,
      competitor_observations: (rowsByTable.get('competitor_observations') || []).map((r) => ({
        id: String(r.id),
        competitorId: String(r.competitor_id),
        observationType: r.observation_type,
        title: String(r.title),
        summary: String(r.summary),
        sourceUrl: String(r.source_url),
        observedAt: String(r.observed_at),
      })),
      competitor_reports: (rowsByTable.get('competitor_reports') || []).map((r) => ({
        id: String(r.id),
        reportMonth: String(r.report_month),
        summary: String(r.summary),
        featureGaps: safeJsonParse<string[]>(r.feature_gaps, []),
        recommendations: safeJsonParse<string[]>(r.recommendations, []),
        createdAt: String(r.created_at),
      })),
      teacher_approvals: (rowsByTable.get('teacher_approvals') || []).map((r) => ({
        id: String(r.id),
        questionId: String(r.question_id),
        teacherEmail: String(r.teacher_email),
        action: r.action,
        notes: r.notes ?? undefined,
        createdAt: String(r.created_at),
      })),
      publishing_events: (rowsByTable.get('publishing_events') || []).map((r) => ({
        id: String(r.id),
        entityType: String(r.entity_type),
        entityId: String(r.entity_id),
        versionNumber: Number(r.version_number),
        publishedBy: String(r.published_by),
        targetTiers: safeJsonParse<MembershipTier[]>(r.target_tiers, ['pro', 'premium']),
        publishedAt: String(r.published_at),
      })),
      membership_entitlements: entitlements,
      student_learning_progress: (rowsByTable.get('student_learning_progress') || []).map((r) => ({
        id: String(r.id),
        userId: String(r.user_id),
        jlptLevel: r.jlpt_level,
        weakCategories: safeJsonParse<string[]>(r.weak_categories, []),
        weakGrammarPatterns: safeJsonParse<string[]>(r.weak_grammar_patterns, []),
        weakVocabularyTerms: safeJsonParse<string[]>(r.weak_vocabulary_terms, []),
        weakKanjiChars: safeJsonParse<string[]>(r.weak_kanji_chars, []),
        recommendedSrsCards: safeJsonParse(r.recommended_srs_cards, []),
        lastExamId: r.last_exam_id ?? undefined,
        updatedAt: String(r.updated_at),
      })),
      ai_usage_logs: (rowsByTable.get('ai_usage_logs') || []).map((r) => ({
        id: String(r.id),
        jobId: r.job_id ?? undefined,
        agentName: String(r.agent_name),
        modelName: String(r.model_name),
        inputTokens: Number(r.input_tokens ?? 0),
        outputTokens: Number(r.output_tokens ?? 0),
        estimatedCostUsd: Number(r.estimated_cost_usd ?? 0),
        latencyMs: Number(r.latency_ms ?? 0),
        success: toBool(r.success, true),
        createdAt: String(r.created_at),
      })),
      research_audit_logs:
        rawAudits.length > 0
          ? rawAudits.map((r) => ({
              id: String(r.id),
              actor: String(r.actor),
              role: r.role,
              action: String(r.action),
              entityType: r.entity_type ?? undefined,
              entityId: r.entity_id ?? undefined,
              details: String(r.details),
              status: r.status,
              createdAt: String(r.created_at),
            }))
          : seed.research_audit_logs,
      scheduler_config: schedulerConfig,
    };
  }

  private async fetchD1CanonicalKeyMaps(): Promise<{
    sourcesByUrl: Map<string, string>;
    docsBySourceAndChecksum: Map<string, string>;
    blueprintsByKey: Map<string, string>;
    competitorsByName: Map<string, string>;
  }> {
    const results = await batchCloudflareD1([
      { sql: 'SELECT id, url FROM research_sources' },
      { sql: 'SELECT id, source_id, checksum_sha256 FROM research_documents' },
      { sql: 'SELECT id, track, jlpt_level, category, mondai_label FROM jlpt_question_blueprints' },
      { sql: 'SELECT id, name FROM competitor_profiles' },
    ]);

    const sourcesByUrl = new Map<string, string>();
    for (const r of results[0]?.results || []) {
      if (r.url != null && r.id != null) {
        sourcesByUrl.set(String(r.url), String(r.id));
      }
    }

    const docsBySourceAndChecksum = new Map<string, string>();
    for (const r of results[1]?.results || []) {
      if (r.source_id != null && r.checksum_sha256 != null && r.id != null) {
        docsBySourceAndChecksum.set(`${String(r.source_id)}\0${String(r.checksum_sha256)}`, String(r.id));
      }
    }

    const blueprintsByKey = new Map<string, string>();
    for (const r of results[2]?.results || []) {
      if (r.track != null && r.jlpt_level != null && r.category != null && r.mondai_label != null && r.id != null) {
        blueprintsByKey.set(
          `${String(r.track)}\0${String(r.jlpt_level)}\0${String(r.category)}\0${String(r.mondai_label)}`,
          String(r.id)
        );
      }
    }

    const competitorsByName = new Map<string, string>();
    for (const r of results[3]?.results || []) {
      if (r.name != null && r.id != null) {
        competitorsByName.set(String(r.name), String(r.id));
      }
    }

    return { sourcesByUrl, docsBySourceAndChecksum, blueprintsByKey, competitorsByName };
  }

  private buildD1UpsertStatements(
    snapshot: IntelligenceDatabaseState,
    existingD1Keys?: {
      sourcesByUrl: Map<string, string>;
      docsBySourceAndChecksum: Map<string, string>;
      blueprintsByKey: Map<string, string>;
      competitorsByName: Map<string, string>;
    }
  ): D1Statement[] {
    const stmts: D1Statement[] = [];

    const dedupeByKey = <T extends { id: string; createdAt?: string }>(
      items: T[],
      getKey: (item: T) => string,
      d1KeyToId?: Map<string, string>
    ): { deduped: T[]; idMap: Map<string, string>; validIds: Set<string> } => {
      const byKey = new Map<string, T>();
      for (const item of items) {
        const key = getKey(item);
        const existing = byKey.get(key);
        if (!existing) {
          byKey.set(key, item);
        } else {
          const d1Id = d1KeyToId?.get(key);
          if (d1Id && item.id === d1Id) {
            byKey.set(key, item);
          } else if (d1Id && existing.id === d1Id) {
            // Keep existing item matching the canonical pre-existing D1 ID
          } else {
            const existingTs = existing.createdAt ? Date.parse(existing.createdAt) : Number.MAX_SAFE_INTEGER;
            const itemTs = item.createdAt ? Date.parse(item.createdAt) : Number.MAX_SAFE_INTEGER;
            if (!Number.isNaN(itemTs) && (Number.isNaN(existingTs) || itemTs < existingTs)) {
              byKey.set(key, item);
            }
          }
        }
      }
      const deduped: T[] = [];
      const resolvedByKey = new Map<string, string>();
      for (const [key, item] of byKey.entries()) {
        const canonicalId = d1KeyToId?.get(key) ?? item.id;
        resolvedByKey.set(key, canonicalId);
        deduped.push(canonicalId === item.id ? item : { ...item, id: canonicalId });
      }
      const idMap = new Map<string, string>();
      for (const item of items) {
        const canonicalId = resolvedByKey.get(getKey(item)) ?? item.id;
        idMap.set(item.id, canonicalId);
      }
      const validIds = new Set(deduped.map((x) => x.id));
      return { deduped, idMap, validIds };
    };

    const {
      deduped: dedupedSources,
      idMap: sourceIdMap,
      validIds: sourceIds,
    } = dedupeByKey(snapshot.research_sources, (s) => s.url, existingD1Keys?.sourcesByUrl);

    const {
      deduped: dedupedDocs,
      idMap: docIdMap,
      validIds: docIds,
    } = dedupeByKey(
      snapshot.research_documents.filter((d) => sourceIds.has(sourceIdMap.get(d.sourceId) ?? d.sourceId)),
      (d) => `${sourceIdMap.get(d.sourceId) ?? d.sourceId}\0${d.checksumSha256}`,
      existingD1Keys?.docsBySourceAndChecksum
    );

    const {
      deduped: dedupedBlueprints,
      idMap: blueprintIdMap,
      validIds: blueprintIds,
    } = dedupeByKey(
      snapshot.jlpt_question_blueprints,
      (bp) => `${bp.track}\0${bp.jlptLevel}\0${bp.category}\0${bp.mondaiLabel}`,
      existingD1Keys?.blueprintsByKey
    );

    const {
      deduped: dedupedCompetitors,
      idMap: competitorIdMap,
      validIds: competitorIds,
    } = dedupeByKey(snapshot.competitor_profiles, (cp) => cp.name, existingD1Keys?.competitorsByName);

    const jobIds = new Set(snapshot.research_jobs.map((x) => x.id));
    const questionIds = new Set(snapshot.question_bank.map((x) => x.id));
    const templateIds = new Set(snapshot.exam_templates.map((x) => x.id));

    // 1. research_sources
    for (const s of dedupedSources) {
      stmts.push({
        sql: `INSERT INTO research_sources (
          id, source_name, url, allowed_domain, source_category, permission_status,
          copyright_license, allowed_usage, last_checked_at, last_modified_at,
          reliability_score, monitoring_frequency, is_active, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          source_name = excluded.source_name,
          url = excluded.url,
          allowed_domain = excluded.allowed_domain,
          source_category = excluded.source_category,
          permission_status = excluded.permission_status,
          copyright_license = excluded.copyright_license,
          allowed_usage = excluded.allowed_usage,
          last_checked_at = excluded.last_checked_at,
          last_modified_at = excluded.last_modified_at,
          reliability_score = excluded.reliability_score,
          monitoring_frequency = excluded.monitoring_frequency,
          is_active = excluded.is_active,
          updated_at = excluded.updated_at
        ON CONFLICT(url) DO UPDATE SET
          source_name = excluded.source_name,
          allowed_domain = excluded.allowed_domain,
          source_category = excluded.source_category,
          permission_status = excluded.permission_status,
          copyright_license = excluded.copyright_license,
          allowed_usage = excluded.allowed_usage,
          last_checked_at = excluded.last_checked_at,
          last_modified_at = excluded.last_modified_at,
          reliability_score = excluded.reliability_score,
          monitoring_frequency = excluded.monitoring_frequency,
          is_active = excluded.is_active,
          updated_at = excluded.updated_at`,
        params: [
          s.id,
          s.sourceName,
          s.url,
          s.allowedDomain,
          s.sourceCategory,
          s.permissionStatus,
          s.copyrightLicense,
          s.allowedUsage,
          s.lastCheckedAt ?? null,
          s.lastModifiedAt ?? null,
          s.reliabilityScore,
          s.monitoringFrequency,
          toSqlBool(s.isActive, true),
          s.createdAt,
          s.updatedAt,
        ],
      });
    }

    // 2. source_permissions
    for (const p of snapshot.source_permissions) {
      const safeSourceId = sourceIdMap.get(p.sourceId) ?? p.sourceId;
      if (!sourceIds.has(safeSourceId)) continue;
      stmts.push({
        sql: `INSERT INTO source_permissions (
          id, source_id, robots_txt_allowed, allows_pdf_download, allows_text_extraction,
          allows_derivative_questions, attribution_required, attribution_text, verified_by, verified_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          source_id = excluded.source_id,
          robots_txt_allowed = excluded.robots_txt_allowed,
          allows_pdf_download = excluded.allows_pdf_download,
          allows_text_extraction = excluded.allows_text_extraction,
          allows_derivative_questions = excluded.allows_derivative_questions,
          attribution_required = excluded.attribution_required,
          attribution_text = excluded.attribution_text,
          verified_by = excluded.verified_by,
          verified_at = excluded.verified_at`,
        params: [
          p.id,
          safeSourceId,
          toSqlBool(p.robotsTxtAllowed, true),
          toSqlBool(p.allowsPdfDownload, false),
          toSqlBool(p.allowsTextExtraction, true),
          toSqlBool(p.allowsDerivativeQuestions, true),
          toSqlBool(p.attributionRequired, true),
          p.attributionText ?? null,
          p.verifiedBy ?? null,
          p.verifiedAt,
        ],
      });
    }

    // 3. research_jobs
    for (const j of snapshot.research_jobs) {
      stmts.push({
        sql: `INSERT INTO research_jobs (
          id, job_type, target_level, status, current_agent, retry_count, max_retries,
          sources_checked, documents_discovered, documents_processed, findings_generated,
          questions_drafted, questions_validated, questions_rejected, estimated_cost_usd,
          error_message, triggered_by, started_at, completed_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          job_type = excluded.job_type,
          target_level = excluded.target_level,
          status = excluded.status,
          current_agent = excluded.current_agent,
          retry_count = excluded.retry_count,
          max_retries = excluded.max_retries,
          sources_checked = excluded.sources_checked,
          documents_discovered = excluded.documents_discovered,
          documents_processed = excluded.documents_processed,
          findings_generated = excluded.findings_generated,
          questions_drafted = excluded.questions_drafted,
          questions_validated = excluded.questions_validated,
          questions_rejected = excluded.questions_rejected,
          estimated_cost_usd = excluded.estimated_cost_usd,
          error_message = excluded.error_message,
          triggered_by = excluded.triggered_by,
          started_at = excluded.started_at,
          completed_at = excluded.completed_at`,
        params: [
          j.id,
          j.jobType,
          j.targetLevel ?? null,
          j.status,
          j.currentAgent ?? null,
          j.retryCount,
          j.maxRetries,
          j.sourcesChecked,
          j.documentsDiscovered,
          j.documentsProcessed,
          j.findingsGenerated,
          j.questionsDrafted,
          j.questionsValidated,
          j.questionsRejected,
          j.estimatedCostUsd,
          j.errorMessage ?? null,
          j.triggeredBy,
          j.startedAt ?? null,
          j.completedAt ?? null,
          j.createdAt,
        ],
      });
    }

    // 4. research_documents
    for (const d of dedupedDocs) {
      const safeSourceId = sourceIdMap.get(d.sourceId) ?? d.sourceId;
      if (!sourceIds.has(safeSourceId)) continue;
      const safeJobId = d.jobId && jobIds.has(d.jobId) ? d.jobId : null;
      stmts.push({
        sql: `INSERT INTO research_documents (
          id, source_id, job_id, title, source_url, document_type, license_info,
          checksum_sha256, raw_text, storage_path, publication_date, current_version,
          processing_status, content_categories, embedding, extracted_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          source_id = excluded.source_id,
          job_id = excluded.job_id,
          title = excluded.title,
          source_url = excluded.source_url,
          document_type = excluded.document_type,
          license_info = excluded.license_info,
          checksum_sha256 = excluded.checksum_sha256,
          raw_text = excluded.raw_text,
          storage_path = excluded.storage_path,
          publication_date = excluded.publication_date,
          current_version = excluded.current_version,
          processing_status = excluded.processing_status,
          content_categories = excluded.content_categories,
          extracted_at = excluded.extracted_at
        ON CONFLICT(source_id, checksum_sha256) DO UPDATE SET
          job_id = excluded.job_id,
          title = excluded.title,
          source_url = excluded.source_url,
          document_type = excluded.document_type,
          license_info = excluded.license_info,
          raw_text = excluded.raw_text,
          storage_path = excluded.storage_path,
          publication_date = excluded.publication_date,
          current_version = excluded.current_version,
          processing_status = excluded.processing_status,
          content_categories = excluded.content_categories,
          extracted_at = excluded.extracted_at`,
        params: [
          d.id,
          safeSourceId,
          safeJobId,
          d.title,
          d.sourceUrl,
          d.documentType,
          d.licenseInfo,
          d.checksumSha256,
          d.rawText,
          d.storagePath ?? null,
          d.publicationDate ?? null,
          d.currentVersion,
          d.processingStatus,
          JSON.stringify(d.contentCategories || []),
          null,
          d.extractedAt ?? null,
          d.createdAt,
        ],
      });
    }

    // 5. research_document_versions
    for (const dv of snapshot.research_document_versions) {
      const safeDocId = docIdMap.get(dv.documentId) ?? dv.documentId;
      if (!docIds.has(safeDocId)) continue;
      stmts.push({
        sql: `INSERT INTO research_document_versions (
          id, document_id, version_number, checksum_sha256, diff_summary, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(document_id, version_number) DO UPDATE SET
          checksum_sha256 = excluded.checksum_sha256,
          diff_summary = excluded.diff_summary`,
        params: [dv.id, safeDocId, dv.versionNumber, dv.checksumSha256, dv.diffSummary ?? null, dv.createdAt],
      });
    }

    // 6. extracted_content
    for (const ec of snapshot.extracted_content) {
      const safeDocId = docIdMap.get(ec.documentId) ?? ec.documentId;
      if (!docIds.has(safeDocId)) continue;
      stmts.push({
        sql: `INSERT INTO extracted_content (
          id, document_id, jlpt_level, content_type, structured_payload,
          extraction_method, ocr_used, confidence_score, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          document_id = excluded.document_id,
          jlpt_level = excluded.jlpt_level,
          content_type = excluded.content_type,
          structured_payload = excluded.structured_payload,
          extraction_method = excluded.extraction_method,
          ocr_used = excluded.ocr_used,
          confidence_score = excluded.confidence_score`,
        params: [
          ec.id,
          safeDocId,
          ec.jlptLevel ?? null,
          ec.contentType,
          JSON.stringify(ec.structuredPayload || {}),
          ec.extractionMethod,
          toSqlBool(ec.ocrUsed, false),
          ec.confidenceScore,
          ec.createdAt,
        ],
      });
    }

    // 7. research_findings
    for (const f of snapshot.research_findings) {
      const safeJobId = f.jobId && jobIds.has(f.jobId) ? f.jobId : null;
      const mappedDocId = f.documentId ? (docIdMap.get(f.documentId) ?? f.documentId) : null;
      const safeDocId = mappedDocId && docIds.has(mappedDocId) ? mappedDocId : null;
      stmts.push({
        sql: `INSERT INTO research_findings (
          id, job_id, document_id, jlpt_level, finding_type, title,
          summary, evidence_type, source_url, metadata, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          job_id = excluded.job_id,
          document_id = excluded.document_id,
          jlpt_level = excluded.jlpt_level,
          finding_type = excluded.finding_type,
          title = excluded.title,
          summary = excluded.summary,
          evidence_type = excluded.evidence_type,
          source_url = excluded.source_url,
          metadata = excluded.metadata`,
        params: [
          f.id,
          safeJobId,
          safeDocId,
          f.jlptLevel,
          f.findingType,
          f.title,
          f.summary,
          f.evidenceType,
          f.sourceUrl ?? null,
          JSON.stringify(f.metadata || {}),
          f.createdAt,
        ],
      });
    }

    // 8. jlpt_topic_intelligence
    for (const ti of snapshot.jlpt_topic_intelligence) {
      stmts.push({
        sql: `INSERT INTO jlpt_topic_intelligence (
          id, track, jlpt_level, topic_category, topic_name, observed_document_count,
          current_academy_coverage, coverage_gap_score, difficulty_rating, avg_solving_seconds,
          distractor_patterns, contextual_notes, is_ai_estimate, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(track, jlpt_level, topic_category, topic_name) DO UPDATE SET
          observed_document_count = excluded.observed_document_count,
          current_academy_coverage = excluded.current_academy_coverage,
          coverage_gap_score = excluded.coverage_gap_score,
          difficulty_rating = excluded.difficulty_rating,
          avg_solving_seconds = excluded.avg_solving_seconds,
          distractor_patterns = excluded.distractor_patterns,
          contextual_notes = excluded.contextual_notes,
          is_ai_estimate = excluded.is_ai_estimate,
          updated_at = excluded.updated_at`,
        params: [
          ti.id,
          ti.track,
          ti.jlptLevel,
          ti.topicCategory,
          ti.topicName,
          ti.observedDocumentCount,
          ti.currentAcademyCoverage,
          ti.coverageGapScore,
          ti.difficultyRating,
          ti.avgSolvingSeconds,
          JSON.stringify(ti.distractorPatterns || []),
          ti.contextualNotes,
          toSqlBool(ti.isAiEstimate, false),
          ti.updatedAt,
        ],
      });
    }

    // 9. jlpt_question_blueprints
    for (const bp of dedupedBlueprints) {
      stmts.push({
        sql: `INSERT INTO jlpt_question_blueprints (
          id, track, jlpt_level, category, mondai_label, prompt_template,
          option_count, estimated_seconds, difficulty_band, distractor_rules, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          track = excluded.track,
          jlpt_level = excluded.jlpt_level,
          category = excluded.category,
          mondai_label = excluded.mondai_label,
          prompt_template = excluded.prompt_template,
          option_count = excluded.option_count,
          estimated_seconds = excluded.estimated_seconds,
          difficulty_band = excluded.difficulty_band,
          distractor_rules = excluded.distractor_rules
        ON CONFLICT(track, jlpt_level, category, mondai_label) DO UPDATE SET
          prompt_template = excluded.prompt_template,
          option_count = excluded.option_count,
          estimated_seconds = excluded.estimated_seconds,
          difficulty_band = excluded.difficulty_band,
          distractor_rules = excluded.distractor_rules`,
        params: [
          bp.id,
          bp.track,
          bp.jlptLevel,
          bp.category,
          bp.mondaiLabel,
          bp.promptTemplate,
          bp.optionCount,
          bp.estimatedSeconds,
          bp.difficultyBand,
          JSON.stringify(bp.distractorRules || []),
          bp.createdAt,
        ],
      });
    }

    // 10. question_bank
    for (const q of snapshot.question_bank) {
      const safeJobId = q.jobId && jobIds.has(q.jobId) ? q.jobId : null;
      const mappedBpId = q.blueprintId ? (blueprintIdMap.get(q.blueprintId) ?? q.blueprintId) : null;
      const safeBpId = mappedBpId && blueprintIds.has(mappedBpId) ? mappedBpId : null;
      stmts.push({
        sql: `INSERT INTO question_bank (
          id, job_id, blueprint_id, track, jlpt_level, category, mondai_label, difficulty,
          prompt, prompt_furigana, reading_passage, listening_script, audio_text, audio_storage_path,
          options, correct_index, explanation, incorrect_option_explanations,
          vocabulary_mappings, grammar_mappings, kanji_mappings, source_references,
          generation_model, generated_at, validation_status, approval_status, membership_tier,
          version, published_at, research_data, tags, embedding, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          job_id = excluded.job_id,
          blueprint_id = excluded.blueprint_id,
          track = excluded.track,
          jlpt_level = excluded.jlpt_level,
          category = excluded.category,
          mondai_label = excluded.mondai_label,
          difficulty = excluded.difficulty,
          prompt = excluded.prompt,
          prompt_furigana = excluded.prompt_furigana,
          reading_passage = excluded.reading_passage,
          listening_script = excluded.listening_script,
          audio_text = excluded.audio_text,
          audio_storage_path = excluded.audio_storage_path,
          options = excluded.options,
          correct_index = excluded.correct_index,
          explanation = excluded.explanation,
          incorrect_option_explanations = excluded.incorrect_option_explanations,
          vocabulary_mappings = excluded.vocabulary_mappings,
          grammar_mappings = excluded.grammar_mappings,
          kanji_mappings = excluded.kanji_mappings,
          source_references = excluded.source_references,
          generation_model = excluded.generation_model,
          generated_at = excluded.generated_at,
          validation_status = excluded.validation_status,
          approval_status = excluded.approval_status,
          membership_tier = excluded.membership_tier,
          version = excluded.version,
          published_at = excluded.published_at,
          research_data = excluded.research_data,
          tags = excluded.tags,
          updated_at = excluded.updated_at`,
        params: [
          q.id,
          safeJobId,
          safeBpId,
          q.track,
          q.jlptLevel,
          q.category,
          q.mondaiLabel,
          q.difficulty,
          q.prompt,
          q.promptFurigana ?? null,
          q.readingPassage ?? null,
          q.listeningScript ?? null,
          q.audioText ?? null,
          q.audioStoragePath ?? null,
          JSON.stringify(q.options || []),
          q.correctIndex,
          q.explanation,
          JSON.stringify(q.incorrectOptionExplanations || []),
          JSON.stringify(q.vocabularyMappings || []),
          JSON.stringify(q.grammarMappings || []),
          JSON.stringify(q.kanjiMappings || []),
          JSON.stringify(q.sourceReferences || []),
          q.generationModel,
          q.generatedAt,
          q.validationStatus,
          q.approvalStatus,
          q.membershipTier,
          q.version,
          q.publishedAt ?? null,
          q.researchData ? JSON.stringify(q.researchData) : null,
          JSON.stringify(q.tags || []),
          null,
          q.createdAt,
          q.updatedAt,
        ],
      });
    }

    // 11. question_versions
    for (const qv of snapshot.question_versions) {
      if (!questionIds.has(qv.questionId)) continue;
      stmts.push({
        sql: `INSERT INTO question_versions (
          id, question_id, version_number, snapshot, changed_by, change_reason, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(question_id, version_number) DO UPDATE SET
          snapshot = excluded.snapshot,
          changed_by = excluded.changed_by,
          change_reason = excluded.change_reason`,
        params: [
          qv.id,
          qv.questionId,
          qv.versionNumber,
          JSON.stringify(qv.snapshot || {}),
          qv.changedBy,
          qv.changeReason ?? null,
          qv.createdAt,
        ],
      });
    }

    // 12. question_validations (no strict FK on question_id so TEST-INVALID-1 persists)
    for (const v of snapshot.question_validations) {
      stmts.push({
        sql: `INSERT INTO question_validations (
          id, question_id, validator_model, grammar_ok, vocab_ok, kanji_readings_ok,
          hiragana_katakana_ok, naturalness_score, answer_unambiguous, distractor_quality_score,
          explanation_accurate, jlpt_level_suitable, duplicate_similarity, copyright_similarity,
          overall_confidence, passed, issues, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          question_id = excluded.question_id,
          validator_model = excluded.validator_model,
          grammar_ok = excluded.grammar_ok,
          vocab_ok = excluded.vocab_ok,
          kanji_readings_ok = excluded.kanji_readings_ok,
          hiragana_katakana_ok = excluded.hiragana_katakana_ok,
          naturalness_score = excluded.naturalness_score,
          answer_unambiguous = excluded.answer_unambiguous,
          distractor_quality_score = excluded.distractor_quality_score,
          explanation_accurate = excluded.explanation_accurate,
          jlpt_level_suitable = excluded.jlpt_level_suitable,
          duplicate_similarity = excluded.duplicate_similarity,
          copyright_similarity = excluded.copyright_similarity,
          overall_confidence = excluded.overall_confidence,
          passed = excluded.passed,
          issues = excluded.issues`,
        params: [
          v.id,
          v.questionId,
          v.validatorModel,
          toSqlBool(v.grammarOk),
          toSqlBool(v.vocabOk),
          toSqlBool(v.kanjiReadingsOk),
          toSqlBool(v.hiraganaKatakanaOk),
          v.naturalnessScore,
          toSqlBool(v.answerUnambiguous),
          v.distractorQualityScore,
          toSqlBool(v.explanationAccurate),
          toSqlBool(v.jlptLevelSuitable),
          v.duplicateSimilarity,
          v.copyrightSimilarity,
          v.overallConfidence,
          toSqlBool(v.passed),
          JSON.stringify(v.issues || []),
          v.createdAt,
        ],
      });
    }

    // 13. question_review_queue
    for (const rq of snapshot.question_review_queue) {
      if (!questionIds.has(rq.questionId)) continue;
      stmts.push({
        sql: `INSERT INTO question_review_queue (
          id, question_id, assigned_teacher_email, priority, status,
          validation_warnings, duplicate_warnings, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(question_id) DO UPDATE SET
          assigned_teacher_email = excluded.assigned_teacher_email,
          priority = excluded.priority,
          status = excluded.status,
          validation_warnings = excluded.validation_warnings,
          duplicate_warnings = excluded.duplicate_warnings,
          updated_at = excluded.updated_at`,
        params: [
          rq.id,
          rq.questionId,
          rq.assignedTeacherEmail ?? null,
          rq.priority,
          rq.status,
          JSON.stringify(rq.validationWarnings || []),
          JSON.stringify(rq.duplicateWarnings || []),
          rq.createdAt,
          rq.updatedAt,
        ],
      });
    }

    // 14. vocabulary_library
    for (const v of snapshot.vocabulary_library) {
      const mappedSrcDocId = v.sourceDocumentId ? (docIdMap.get(v.sourceDocumentId) ?? v.sourceDocumentId) : null;
      const safeSrcDocId = mappedSrcDocId && docIds.has(mappedSrcDocId) ? mappedSrcDocId : null;
      stmts.push({
        sql: `INSERT INTO vocabulary_library (
          id, jlpt_level, term, reading, romaji, meaning, pitch_accent, part_of_speech,
          example_jp, example_en, source_document_id, approval_status, membership_tier, version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(jlpt_level, term, reading) DO UPDATE SET
          romaji = excluded.romaji,
          meaning = excluded.meaning,
          pitch_accent = excluded.pitch_accent,
          part_of_speech = excluded.part_of_speech,
          example_jp = excluded.example_jp,
          example_en = excluded.example_en,
          source_document_id = excluded.source_document_id,
          approval_status = excluded.approval_status,
          membership_tier = excluded.membership_tier,
          version = excluded.version`,
        params: [
          v.id,
          v.jlptLevel,
          v.term,
          v.reading,
          v.romaji ?? null,
          v.meaning,
          v.pitchAccent ?? null,
          v.partOfSpeech ?? null,
          v.exampleJp ?? null,
          v.exampleEn ?? null,
          safeSrcDocId,
          v.approvalStatus,
          v.membershipTier,
          v.version,
          v.createdAt,
        ],
      });
    }

    // 15. grammar_library
    for (const g of snapshot.grammar_library) {
      const mappedSrcDocId = g.sourceDocumentId ? (docIdMap.get(g.sourceDocumentId) ?? g.sourceDocumentId) : null;
      const safeSrcDocId = mappedSrcDocId && docIds.has(mappedSrcDocId) ? mappedSrcDocId : null;
      stmts.push({
        sql: `INSERT INTO grammar_library (
          id, jlpt_level, pattern, reading, meaning, structure, nuance, formation_rules,
          example_jp, example_en, source_document_id, approval_status, membership_tier, version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(jlpt_level, pattern) DO UPDATE SET
          reading = excluded.reading,
          meaning = excluded.meaning,
          structure = excluded.structure,
          nuance = excluded.nuance,
          formation_rules = excluded.formation_rules,
          example_jp = excluded.example_jp,
          example_en = excluded.example_en,
          source_document_id = excluded.source_document_id,
          approval_status = excluded.approval_status,
          membership_tier = excluded.membership_tier,
          version = excluded.version`,
        params: [
          g.id,
          g.jlptLevel,
          g.pattern,
          g.reading ?? null,
          g.meaning,
          g.structure,
          g.nuance ?? null,
          JSON.stringify(g.formationRules || []),
          g.exampleJp ?? null,
          g.exampleEn ?? null,
          safeSrcDocId,
          g.approvalStatus,
          g.membershipTier,
          g.version,
          g.createdAt,
        ],
      });
    }

    // 16. kanji_library
    for (const k of snapshot.kanji_library) {
      const mappedSrcDocId = k.sourceDocumentId ? (docIdMap.get(k.sourceDocumentId) ?? k.sourceDocumentId) : null;
      const safeSrcDocId = mappedSrcDocId && docIds.has(mappedSrcDocId) ? mappedSrcDocId : null;
      stmts.push({
        sql: `INSERT INTO kanji_library (
          id, jlpt_level, kanji, onyomi, kunyomi, meaning, strokes, radical,
          examples, source_document_id, approval_status, membership_tier, version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(kanji) DO UPDATE SET
          jlpt_level = excluded.jlpt_level,
          onyomi = excluded.onyomi,
          kunyomi = excluded.kunyomi,
          meaning = excluded.meaning,
          strokes = excluded.strokes,
          radical = excluded.radical,
          examples = excluded.examples,
          source_document_id = excluded.source_document_id,
          approval_status = excluded.approval_status,
          membership_tier = excluded.membership_tier,
          version = excluded.version`,
        params: [
          k.id,
          k.jlptLevel,
          k.kanji,
          k.onyomi ?? null,
          k.kunyomi ?? null,
          k.meaning,
          k.strokes ?? null,
          k.radical ?? null,
          JSON.stringify(k.examples || []),
          safeSrcDocId,
          k.approvalStatus,
          k.membershipTier,
          k.version,
          k.createdAt,
        ],
      });
    }

    // 17. reading_library
    for (const r of snapshot.reading_library) {
      const mappedSrcDocId = r.sourceDocumentId ? (docIdMap.get(r.sourceDocumentId) ?? r.sourceDocumentId) : null;
      const safeSrcDocId = mappedSrcDocId && docIds.has(mappedSrcDocId) ? mappedSrcDocId : null;
      stmts.push({
        sql: `INSERT INTO reading_library (
          id, jlpt_level, title, passage_jp, passage_en, word_count,
          source_document_id, approval_status, membership_tier, version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          jlpt_level = excluded.jlpt_level,
          title = excluded.title,
          passage_jp = excluded.passage_jp,
          passage_en = excluded.passage_en,
          word_count = excluded.word_count,
          source_document_id = excluded.source_document_id,
          approval_status = excluded.approval_status,
          membership_tier = excluded.membership_tier,
          version = excluded.version`,
        params: [
          r.id,
          r.jlptLevel,
          r.title,
          r.passageJp,
          r.passageEn ?? null,
          r.wordCount ?? null,
          safeSrcDocId,
          r.approvalStatus,
          r.membershipTier,
          r.version,
          r.createdAt,
        ],
      });
    }

    // 18. listening_library
    for (const l of snapshot.listening_library) {
      const mappedSrcDocId = l.sourceDocumentId ? (docIdMap.get(l.sourceDocumentId) ?? l.sourceDocumentId) : null;
      const safeSrcDocId = mappedSrcDocId && docIds.has(mappedSrcDocId) ? mappedSrcDocId : null;
      stmts.push({
        sql: `INSERT INTO listening_library (
          id, jlpt_level, title, script_jp, audio_text, audio_storage_path, speakers,
          source_document_id, approval_status, membership_tier, version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          jlpt_level = excluded.jlpt_level,
          title = excluded.title,
          script_jp = excluded.script_jp,
          audio_text = excluded.audio_text,
          audio_storage_path = excluded.audio_storage_path,
          speakers = excluded.speakers,
          source_document_id = excluded.source_document_id,
          approval_status = excluded.approval_status,
          membership_tier = excluded.membership_tier,
          version = excluded.version`,
        params: [
          l.id,
          l.jlptLevel,
          l.title,
          l.scriptJp,
          l.audioText,
          l.audioStoragePath ?? null,
          JSON.stringify(l.speakers || []),
          safeSrcDocId,
          l.approvalStatus,
          l.membershipTier,
          l.version,
          l.createdAt,
        ],
      });
    }

    // 19. learning_content_versions
    for (const lcv of snapshot.learning_content_versions) {
      stmts.push({
        sql: `INSERT INTO learning_content_versions (
          id, content_table, content_id, version_number, changed_by, snapshot, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          content_table = excluded.content_table,
          content_id = excluded.content_id,
          version_number = excluded.version_number,
          changed_by = excluded.changed_by,
          snapshot = excluded.snapshot`,
        params: [
          lcv.id,
          lcv.contentTable,
          lcv.contentId,
          lcv.versionNumber,
          lcv.changedBy,
          JSON.stringify(lcv.snapshot || {}),
          lcv.createdAt,
        ],
      });
    }

    // 20. exam_templates
    for (const et of snapshot.exam_templates) {
      stmts.push({
        sql: `INSERT INTO exam_templates (
          id, track, jlpt_level, title, is_free_immutable, is_active_locked,
          membership_tier, duration_minutes, total_points, passing_score, version, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          track = excluded.track,
          jlpt_level = excluded.jlpt_level,
          title = excluded.title,
          is_free_immutable = excluded.is_free_immutable,
          is_active_locked = excluded.is_active_locked,
          membership_tier = excluded.membership_tier,
          duration_minutes = excluded.duration_minutes,
          total_points = excluded.total_points,
          passing_score = excluded.passing_score,
          version = excluded.version`,
        params: [
          et.id,
          et.track,
          et.jlptLevel,
          et.title,
          toSqlBool(et.isFreeImmutable, false),
          toSqlBool(et.isActiveLocked, false),
          et.membershipTier,
          et.durationMinutes,
          et.totalPoints,
          et.passingScore,
          et.version,
          et.createdAt,
        ],
      });
    }

    // 21. exam_template_questions
    for (const etq of snapshot.exam_template_questions) {
      if (!templateIds.has(etq.templateId) || !questionIds.has(etq.questionId)) continue;
      stmts.push({
        sql: `INSERT INTO exam_template_questions (
          id, template_id, question_id, section_id, sort_order
        ) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(template_id, question_id) DO UPDATE SET
          section_id = excluded.section_id,
          sort_order = excluded.sort_order`,
        params: [etq.id, etq.templateId, etq.questionId, etq.sectionId, etq.sortOrder],
      });
    }

    // 22. competitor_profiles
    for (const cp of dedupedCompetitors) {
      stmts.push({
        sql: `INSERT INTO competitor_profiles (
          id, name, website_url, focus_areas, public_pricing_summary, is_active, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          website_url = excluded.website_url,
          focus_areas = excluded.focus_areas,
          public_pricing_summary = excluded.public_pricing_summary,
          is_active = excluded.is_active
        ON CONFLICT(name) DO UPDATE SET
          website_url = excluded.website_url,
          focus_areas = excluded.focus_areas,
          public_pricing_summary = excluded.public_pricing_summary,
          is_active = excluded.is_active`,
        params: [
          cp.id,
          cp.name,
          cp.websiteUrl,
          JSON.stringify(cp.focusAreas || []),
          cp.publicPricingSummary ?? null,
          toSqlBool(cp.isActive, true),
          cp.createdAt,
        ],
      });
    }

    // 23. competitor_observations
    for (const co of snapshot.competitor_observations) {
      const safeCompetitorId = competitorIdMap.get(co.competitorId) ?? co.competitorId;
      if (!competitorIds.has(safeCompetitorId)) continue;
      stmts.push({
        sql: `INSERT INTO competitor_observations (
          id, competitor_id, observation_type, title, summary, source_url, observed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          competitor_id = excluded.competitor_id,
          observation_type = excluded.observation_type,
          title = excluded.title,
          summary = excluded.summary,
          source_url = excluded.source_url,
          observed_at = excluded.observed_at`,
        params: [co.id, safeCompetitorId, co.observationType, co.title, co.summary, co.sourceUrl, co.observedAt],
      });
    }

    // 24. competitor_reports
    for (const cr of snapshot.competitor_reports) {
      stmts.push({
        sql: `INSERT INTO competitor_reports (
          id, report_month, summary, feature_gaps, recommendations, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(report_month) DO UPDATE SET
          summary = excluded.summary,
          feature_gaps = excluded.feature_gaps,
          recommendations = excluded.recommendations`,
        params: [
          cr.id,
          cr.reportMonth,
          cr.summary,
          JSON.stringify(cr.featureGaps || []),
          JSON.stringify(cr.recommendations || []),
          cr.createdAt,
        ],
      });
    }

    // 25. teacher_approvals
    for (const ta of snapshot.teacher_approvals) {
      if (!questionIds.has(ta.questionId)) continue;
      stmts.push({
        sql: `INSERT INTO teacher_approvals (
          id, question_id, teacher_email, action, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          question_id = excluded.question_id,
          teacher_email = excluded.teacher_email,
          action = excluded.action,
          notes = excluded.notes`,
        params: [ta.id, ta.questionId, ta.teacherEmail, ta.action, ta.notes ?? null, ta.createdAt],
      });
    }

    // 26. publishing_events
    for (const pe of snapshot.publishing_events) {
      stmts.push({
        sql: `INSERT INTO publishing_events (
          id, entity_type, entity_id, version_number, published_by, target_tiers, published_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          entity_type = excluded.entity_type,
          entity_id = excluded.entity_id,
          version_number = excluded.version_number,
          published_by = excluded.published_by,
          target_tiers = excluded.target_tiers,
          published_at = excluded.published_at`,
        params: [
          pe.id,
          pe.entityType,
          pe.entityId,
          pe.versionNumber,
          pe.publishedBy,
          JSON.stringify(pe.targetTiers || ['pro', 'premium']),
          pe.publishedAt,
        ],
      });
    }

    // 27. membership_entitlements
    for (const tier of ['free', 'pro', 'premium'] as MembershipTier[]) {
      const e = snapshot.membership_entitlements[tier];
      if (!e) continue;
      stmts.push({
        sql: `INSERT INTO membership_entitlements (
          tier, allows_fixed_free_templates, allows_new_approved_questions, allows_expanded_libraries,
          allows_adaptive_mock_exams, allows_ai_explanations, allows_weakness_revision,
          monthly_ai_tutor_quota, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(tier) DO UPDATE SET
          allows_fixed_free_templates = excluded.allows_fixed_free_templates,
          allows_new_approved_questions = excluded.allows_new_approved_questions,
          allows_expanded_libraries = excluded.allows_expanded_libraries,
          allows_adaptive_mock_exams = excluded.allows_adaptive_mock_exams,
          allows_ai_explanations = excluded.allows_ai_explanations,
          allows_weakness_revision = excluded.allows_weakness_revision,
          monthly_ai_tutor_quota = excluded.monthly_ai_tutor_quota,
          updated_at = excluded.updated_at`,
        params: [
          e.tier,
          toSqlBool(e.allowsFixedFreeTemplates, true),
          toSqlBool(e.allowsNewApprovedQuestions, false),
          toSqlBool(e.allowsExpandedLibraries, false),
          toSqlBool(e.allowsAdaptiveMockExams, false),
          toSqlBool(e.allowsAiExplanations, false),
          toSqlBool(e.allowsWeaknessRevision, false),
          e.monthlyAiTutorQuota,
          e.updatedAt,
        ],
      });
    }

    // 28. student_learning_progress
    for (const sp of snapshot.student_learning_progress) {
      stmts.push({
        sql: `INSERT INTO student_learning_progress (
          id, user_id, jlpt_level, weak_categories, weak_grammar_patterns,
          weak_vocabulary_terms, weak_kanji_chars, recommended_srs_cards, last_exam_id, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, jlpt_level) DO UPDATE SET
          weak_categories = excluded.weak_categories,
          weak_grammar_patterns = excluded.weak_grammar_patterns,
          weak_vocabulary_terms = excluded.weak_vocabulary_terms,
          weak_kanji_chars = excluded.weak_kanji_chars,
          recommended_srs_cards = excluded.recommended_srs_cards,
          last_exam_id = excluded.last_exam_id,
          updated_at = excluded.updated_at`,
        params: [
          sp.id,
          sp.userId,
          sp.jlptLevel,
          JSON.stringify(sp.weakCategories || []),
          JSON.stringify(sp.weakGrammarPatterns || []),
          JSON.stringify(sp.weakVocabularyTerms || []),
          JSON.stringify(sp.weakKanjiChars || []),
          JSON.stringify(sp.recommendedSrsCards || []),
          sp.lastExamId ?? null,
          sp.updatedAt,
        ],
      });
    }

    // 29. ai_usage_logs
    for (const u of snapshot.ai_usage_logs) {
      const safeJobId = u.jobId && jobIds.has(u.jobId) ? u.jobId : null;
      stmts.push({
        sql: `INSERT INTO ai_usage_logs (
          id, job_id, agent_name, model_name, input_tokens, output_tokens,
          estimated_cost_usd, latency_ms, success, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          job_id = excluded.job_id,
          agent_name = excluded.agent_name,
          model_name = excluded.model_name,
          input_tokens = excluded.input_tokens,
          output_tokens = excluded.output_tokens,
          estimated_cost_usd = excluded.estimated_cost_usd,
          latency_ms = excluded.latency_ms,
          success = excluded.success`,
        params: [
          u.id,
          safeJobId,
          u.agentName,
          u.modelName,
          u.inputTokens,
          u.outputTokens,
          u.estimatedCostUsd,
          u.latencyMs ?? null,
          toSqlBool(u.success, true),
          u.createdAt,
        ],
      });
    }

    // 30. research_audit_logs
    for (const a of snapshot.research_audit_logs) {
      stmts.push({
        sql: `INSERT INTO research_audit_logs (
          id, actor, role, action, entity_type, entity_id, details, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          actor = excluded.actor,
          role = excluded.role,
          action = excluded.action,
          entity_type = excluded.entity_type,
          entity_id = excluded.entity_id,
          details = excluded.details,
          status = excluded.status`,
        params: [
          a.id,
          a.actor,
          a.role,
          a.action,
          a.entityType ?? null,
          a.entityId ?? null,
          a.details,
          a.status,
          a.createdAt,
        ],
      });
    }

    // 31. scheduler_config
    const sc = snapshot.scheduler_config;
    stmts.push({
      sql: `INSERT INTO scheduler_config (
        id, paused, daily_enabled, weekly_enabled, monthly_enabled, pre_exam_enabled,
        target_exam_date, last_daily_run_at, last_weekly_run_at, last_monthly_run_at,
        last_pre_exam_run_at, monthly_budget_usd, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        paused = excluded.paused,
        daily_enabled = excluded.daily_enabled,
        weekly_enabled = excluded.weekly_enabled,
        monthly_enabled = excluded.monthly_enabled,
        pre_exam_enabled = excluded.pre_exam_enabled,
        target_exam_date = excluded.target_exam_date,
        last_daily_run_at = excluded.last_daily_run_at,
        last_weekly_run_at = excluded.last_weekly_run_at,
        last_monthly_run_at = excluded.last_monthly_run_at,
        last_pre_exam_run_at = excluded.last_pre_exam_run_at,
        monthly_budget_usd = excluded.monthly_budget_usd,
        updated_at = excluded.updated_at`,
      params: [
        'default',
        toSqlBool(sc.paused, false),
        toSqlBool(sc.dailyEnabled, true),
        toSqlBool(sc.weeklyEnabled, true),
        toSqlBool(sc.monthlyEnabled, true),
        toSqlBool(sc.preExamEnabled, true),
        sc.targetExamDate,
        sc.lastDailyRunAt ?? null,
        sc.lastWeeklyRunAt ?? null,
        sc.lastMonthlyRunAt ?? null,
        sc.lastPreExamRunAt ?? null,
        sc.monthlyBudgetUsd,
        new Date().toISOString(),
      ],
    });

    return stmts;
  }

  private async syncAllToCloud(
    snapshot: IntelligenceDatabaseState = structuredClone(this.state)
  ): Promise<{ d1Synced: boolean; kvSynced: boolean; error: string | null }> {
    const d1Configured = this.isCloudflareD1Configured();
    const kvConfigured = this.isCloudflareKvConfigured();

    if (!d1Configured && !kvConfigured) {
      this.dirty = false;
      return { d1Synced: false, kvSynced: false, error: null };
    }

    let d1Synced = false;
    let kvSynced = false;
    const errors: string[] = [];

    if (d1Configured) {
      try {
        await this.ensureD1Schema();
        const existingD1Keys = await this.fetchD1CanonicalKeyMaps();
        const stmts = this.buildD1UpsertStatements(snapshot, existingD1Keys);
        await batchCloudflareD1(stmts);
        d1Synced = true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`D1: ${msg}`);
        console.warn('[IntelligenceStore] Cloudflare D1 sync error:', msg);
      }
    }

    if (kvConfigured) {
      try {
        kvSynced = await kvPutJson(KV_STATE_KEY, snapshot);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        errors.push(`KV: ${msg}`);
        console.warn('[IntelligenceStore] Cloudflare KV sync error:', msg);
      }
    }

    this.dirty = false;
    if (errors.length === 0) {
      this.lastCloudSyncAt = new Date().toISOString();
      this.lastCloudSyncError = null;
      return { d1Synced, kvSynced, error: null };
    }

    const joined = errors.join(' | ');
    this.lastCloudSyncError = joined;
    if (d1Synced || kvSynced) {
      this.lastCloudSyncAt = new Date().toISOString();
    }
    return { d1Synced, kvSynced, error: joined };
  }

  private scheduleCloudSync() {
    if (!this.isCloudflareD1Configured() && !this.isCloudflareKvConfigured()) {
      return;
    }

    this.dirty = true;
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
    }

    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      const snapshot = structuredClone(this.state);
      this.syncChain = this.syncChain
        .then(() => this.syncAllToCloud(snapshot))
        .then(() => {})
        .catch(() => {});
    }, 100);
  }

  public async flushCloudSync(): Promise<{ d1Synced: boolean; kvSynced: boolean; error: string | null }> {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }

    let result: { d1Synced: boolean; kvSynced: boolean; error: string | null } = {
      d1Synced: false,
      kvSynced: false,
      error: null,
    };

    const snapshot = structuredClone(this.state);
    this.syncChain = this.syncChain.then(async () => {
      result = await this.syncAllToCloud(snapshot);
    });
    await this.syncChain;
    return result;
  }

  private loadFromDisk(): IntelligenceDatabaseState {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (fs.existsSync(STORE_PATH)) {
        const raw = fs.readFileSync(STORE_PATH, 'utf8');
        const parsed = JSON.parse(raw) as Partial<IntelligenceDatabaseState>;
        const seed = createInitialSeed();
        return {
          ...seed,
          ...parsed,
          membership_entitlements: {
            ...seed.membership_entitlements,
            ...(parsed.membership_entitlements || {}),
          },
          scheduler_config: {
            ...seed.scheduler_config,
            ...(parsed.scheduler_config || {}),
          },
        };
      }
    } catch (err) {
      console.warn('[IntelligenceStore] Failed to load disk store, using fresh seed:', err);
    }
    const fresh = createInitialSeed();
    this.saveToDisk(fresh);
    return fresh;
  }

  private saveToDisk(data: IntelligenceDatabaseState = this.state) {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch (err) {
      console.error('[IntelligenceStore] Failed to save disk store:', err);
    }
  }

  public getState(): IntelligenceDatabaseState {
    return this.state;
  }

  public commit() {
    this.saveToDisk(this.state);
    this.scheduleCloudSync();
  }

  public getSchedulerConfig(): SchedulerConfig {
    return this.state.scheduler_config;
  }

  public updateSchedulerConfig(patch: Partial<SchedulerConfig>): SchedulerConfig {
    this.state.scheduler_config = { ...this.state.scheduler_config, ...patch };
    this.commit();
    return this.state.scheduler_config;
  }

  public async logAiUsage(entry: AiUsageLog) {
    this.state.ai_usage_logs.unshift(entry);
    if (this.state.ai_usage_logs.length > 500) {
      this.state.ai_usage_logs = this.state.ai_usage_logs.slice(0, 500);
    }
    this.commit();

    if (this.supabase) {
      await this.supabase
        .from('ai_usage_logs')
        .insert({
          id: entry.id,
          job_id: entry.jobId || null,
          agent_name: entry.agentName,
          model_name: entry.modelName,
          input_tokens: entry.inputTokens,
          output_tokens: entry.outputTokens,
          estimated_cost_usd: entry.estimatedCostUsd,
          latency_ms: entry.latencyMs,
          success: entry.success,
          created_at: entry.createdAt,
        })
        .then(
          () => {},
          () => {}
        );
    }
  }

  public getMonthlySpendSummary(): {
    totalCostUsd: number;
    totalCalls: number;
    totalInputTokens: number;
    totalOutputTokens: number;
  } {
    const monthPrefix = new Date().toISOString().slice(0, 7);
    const monthLogs = this.state.ai_usage_logs.filter((l) => l.createdAt.startsWith(monthPrefix));
    return {
      totalCostUsd: Number(monthLogs.reduce((s, l) => s + l.estimatedCostUsd, 0).toFixed(6)),
      totalCalls: monthLogs.length,
      totalInputTokens: monthLogs.reduce((s, l) => s + l.inputTokens, 0),
      totalOutputTokens: monthLogs.reduce((s, l) => s + l.outputTokens, 0),
    };
  }

  public async logAudit(entry: {
    actor: string;
    role: UserRole;
    action: string;
    entityType?: string;
    entityId?: string;
    details: string;
    status: 'info' | 'success' | 'warning' | 'error';
  }) {
    const record: ResearchAuditLog = {
      id: crypto.randomUUID(),
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.state.research_audit_logs.unshift(record);
    if (this.state.research_audit_logs.length > 500) {
      this.state.research_audit_logs = this.state.research_audit_logs.slice(0, 500);
    }
    this.commit();

    if (this.supabase) {
      await this.supabase
        .from('research_audit_logs')
        .insert({
          id: record.id,
          actor: record.actor,
          role: record.role,
          action: record.action,
          entity_type: record.entityType || null,
          entity_id: record.entityId || null,
          details: record.details,
          status: record.status,
          created_at: record.createdAt,
        })
        .then(
          () => {},
          () => {}
        );
    }
  }
}

export const intelligenceStore = new IntelligenceStore();
