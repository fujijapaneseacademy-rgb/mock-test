-- ============================================================================
-- FUJI JAPANESE ACADEMY
-- Autonomous JLPT Research & Content Intelligence Platform
-- Migration 001: Complete 30-Entity Schema + Indexes + RLS Policies
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

-- 1. Enums
DO $$ BEGIN
  CREATE TYPE user_role_enum AS ENUM ('student', 'teacher', 'admin');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE jlpt_level_enum AS ENUM ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE approval_status_enum AS ENUM ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE membership_tier_enum AS ENUM ('free', 'pro', 'premium');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============================================================================
-- ENTITY 1: research_sources
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.research_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_name TEXT NOT NULL,
  url TEXT NOT NULL UNIQUE,
  allowed_domain TEXT NOT NULL,
  source_category TEXT NOT NULL CHECK (source_category IN (
    'official_jlpt', 'japan_foundation', 'open_dictionary', 'open_corpus',
    'academic_paper', 'competitor_public', 'admin_upload'
  )),
  permission_status TEXT NOT NULL DEFAULT 'permitted' CHECK (permission_status IN ('permitted', 'pending_review', 'restricted', 'blocked')),
  copyright_license TEXT NOT NULL,
  allowed_usage TEXT NOT NULL DEFAULT 'pattern_and_extraction',
  last_checked_at TIMESTAMPTZ,
  last_modified_at TIMESTAMPTZ,
  reliability_score NUMERIC(3,2) NOT NULL DEFAULT 0.90 CHECK (reliability_score BETWEEN 0 AND 1),
  monitoring_frequency TEXT NOT NULL DEFAULT 'daily' CHECK (monitoring_frequency IN ('daily', 'weekly', 'monthly', 'pre_exam', 'manual')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITY 2: source_permissions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.source_permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.research_sources(id) ON DELETE CASCADE,
  robots_txt_allowed BOOLEAN NOT NULL DEFAULT TRUE,
  allows_pdf_download BOOLEAN NOT NULL DEFAULT FALSE,
  allows_text_extraction BOOLEAN NOT NULL DEFAULT TRUE,
  allows_derivative_questions BOOLEAN NOT NULL DEFAULT TRUE,
  attribution_required BOOLEAN NOT NULL DEFAULT TRUE,
  attribution_text TEXT,
  verified_by TEXT,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITY 3: research_jobs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.research_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL CHECK (job_type IN ('daily', 'weekly', 'monthly', 'pre_exam', 'manual', 'competitor_scan')),
  target_level jlpt_level_enum DEFAULT 'N5',
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'paused', 'cancelled')),
  current_agent TEXT,
  retry_count INT NOT NULL DEFAULT 0,
  max_retries INT NOT NULL DEFAULT 3,
  sources_checked INT NOT NULL DEFAULT 0,
  documents_discovered INT NOT NULL DEFAULT 0,
  documents_processed INT NOT NULL DEFAULT 0,
  findings_generated INT NOT NULL DEFAULT 0,
  questions_drafted INT NOT NULL DEFAULT 0,
  questions_validated INT NOT NULL DEFAULT 0,
  questions_rejected INT NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
  error_message TEXT,
  triggered_by TEXT NOT NULL DEFAULT 'scheduler',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITY 4: research_documents
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.research_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.research_sources(id) ON DELETE CASCADE,
  job_id UUID REFERENCES public.research_jobs(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'html' CHECK (document_type IN ('html', 'pdf', 'rss', 'api_json', 'admin_upload')),
  license_info TEXT NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  raw_text TEXT NOT NULL,
  storage_path TEXT,
  publication_date TIMESTAMPTZ,
  current_version INT NOT NULL DEFAULT 1,
  processing_status TEXT NOT NULL DEFAULT 'ingested' CHECK (processing_status IN ('ingested', 'processing', 'processed', 'failed', 'duplicate')),
  content_categories TEXT[] NOT NULL DEFAULT '{}',
  embedding VECTOR(768),
  extracted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_id, checksum_sha256)
);

-- ============================================================================
-- ENTITY 5: research_document_versions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.research_document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.research_documents(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  diff_summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, version_number)
);

-- ============================================================================
-- ENTITY 6: extracted_content
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.extracted_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.research_documents(id) ON DELETE CASCADE,
  jlpt_level jlpt_level_enum,
  content_type TEXT NOT NULL CHECK (content_type IN ('vocabulary', 'kanji', 'grammar', 'reading_passage', 'listening_script', 'question_structure', 'table', 'announcement')),
  structured_payload JSONB NOT NULL,
  extraction_method TEXT NOT NULL DEFAULT 'gemini-3.8-flash',
  ocr_used BOOLEAN NOT NULL DEFAULT FALSE,
  confidence_score NUMERIC(4,3) DEFAULT 0.900,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITY 7: research_findings
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.research_findings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES public.research_jobs(id) ON DELETE SET NULL,
  document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  jlpt_level jlpt_level_enum NOT NULL,
  finding_type TEXT NOT NULL CHECK (finding_type IN ('official_update', 'pattern_shift', 'coverage_gap', 'new_vocabulary', 'new_grammar', 'new_kanji', 'difficulty_insight')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  evidence_type TEXT NOT NULL DEFAULT 'observed_fact' CHECK (evidence_type IN ('observed_fact', 'ai_estimate')),
  source_url TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITY 8: jlpt_topic_intelligence
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.jlpt_topic_intelligence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track TEXT NOT NULL DEFAULT 'jlpt' CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level jlpt_level_enum NOT NULL,
  topic_category TEXT NOT NULL,
  topic_name TEXT NOT NULL,
  observed_document_count INT NOT NULL DEFAULT 0,
  current_academy_coverage INT NOT NULL DEFAULT 0,
  coverage_gap_score NUMERIC(4,3) NOT NULL DEFAULT 0,
  difficulty_rating TEXT DEFAULT 'standard',
  avg_solving_seconds INT DEFAULT 60,
  distractor_patterns JSONB DEFAULT '[]',
  contextual_notes TEXT,
  is_ai_estimate BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (track, jlpt_level, topic_category, topic_name)
);

-- ============================================================================
-- ENTITY 9: jlpt_question_blueprints
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.jlpt_question_blueprints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track TEXT NOT NULL DEFAULT 'jlpt' CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level jlpt_level_enum NOT NULL,
  category TEXT NOT NULL,
  mondai_label TEXT NOT NULL,
  prompt_template TEXT NOT NULL,
  option_count INT NOT NULL DEFAULT 4,
  estimated_seconds INT NOT NULL DEFAULT 45,
  difficulty_band TEXT NOT NULL DEFAULT 'standard',
  distractor_rules JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (track, jlpt_level, category, mondai_label)
);

-- ============================================================================
-- ENTITY 10: question_bank
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.question_bank (
  id TEXT PRIMARY KEY,
  job_id UUID REFERENCES public.research_jobs(id) ON DELETE SET NULL,
  blueprint_id UUID REFERENCES public.jlpt_question_blueprints(id) ON DELETE SET NULL,
  track TEXT NOT NULL DEFAULT 'jlpt' CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level jlpt_level_enum NOT NULL,
  category TEXT NOT NULL,
  mondai_label TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'standard' CHECK (difficulty IN ('foundation', 'standard', 'challenging', 'mastery')),
  prompt TEXT NOT NULL,
  prompt_furigana TEXT,
  reading_passage TEXT,
  listening_script TEXT,
  audio_text TEXT,
  audio_storage_path TEXT,
  options JSONB NOT NULL,
  correct_index INT NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation TEXT NOT NULL,
  incorrect_option_explanations JSONB DEFAULT '[]',
  vocabulary_mappings JSONB DEFAULT '[]',
  grammar_mappings JSONB DEFAULT '[]',
  kanji_mappings JSONB DEFAULT '[]',
  source_references JSONB DEFAULT '[]',
  generation_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending', 'passed', 'failed')),
  approval_status approval_status_enum NOT NULL DEFAULT 'pending_review',
  membership_tier membership_tier_enum NOT NULL DEFAULT 'pro',
  version INT NOT NULL DEFAULT 1,
  published_at TIMESTAMPTZ,
  research_data JSONB,
  tags TEXT[] NOT NULL DEFAULT '{}',
  embedding VECTOR(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITY 11: question_versions
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.question_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id TEXT NOT NULL REFERENCES public.question_bank(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  snapshot JSONB NOT NULL,
  changed_by TEXT NOT NULL,
  change_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (question_id, version_number)
);

-- ============================================================================
-- ENTITY 12: question_validations
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.question_validations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id TEXT NOT NULL REFERENCES public.question_bank(id) ON DELETE CASCADE,
  validator_model TEXT NOT NULL,
  grammar_ok BOOLEAN NOT NULL,
  vocab_ok BOOLEAN NOT NULL,
  kanji_readings_ok BOOLEAN NOT NULL,
  hiragana_katakana_ok BOOLEAN NOT NULL,
  naturalness_score NUMERIC(4,3) NOT NULL,
  answer_unambiguous BOOLEAN NOT NULL,
  distractor_quality_score NUMERIC(4,3) NOT NULL,
  explanation_accurate BOOLEAN NOT NULL,
  jlpt_level_suitable BOOLEAN NOT NULL,
  duplicate_similarity NUMERIC(4,3) NOT NULL DEFAULT 0,
  copyright_similarity NUMERIC(4,3) NOT NULL DEFAULT 0,
  overall_confidence NUMERIC(4,3) NOT NULL,
  passed BOOLEAN NOT NULL,
  issues JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITY 13: question_review_queue
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.question_review_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id TEXT NOT NULL UNIQUE REFERENCES public.question_bank(id) ON DELETE CASCADE,
  assigned_teacher_email TEXT,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'regeneration_requested', 'completed')),
  validation_warnings JSONB DEFAULT '[]',
  duplicate_warnings JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITIES 14–19: Content Libraries & Versioning
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.vocabulary_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jlpt_level jlpt_level_enum NOT NULL,
  term TEXT NOT NULL,
  reading TEXT NOT NULL,
  romaji TEXT,
  meaning TEXT NOT NULL,
  pitch_accent TEXT,
  part_of_speech TEXT,
  example_jp TEXT,
  example_en TEXT,
  source_document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  approval_status approval_status_enum NOT NULL DEFAULT 'pending_review',
  membership_tier membership_tier_enum NOT NULL DEFAULT 'free',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (jlpt_level, term, reading)
);

CREATE TABLE IF NOT EXISTS public.grammar_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jlpt_level jlpt_level_enum NOT NULL,
  pattern TEXT NOT NULL,
  reading TEXT,
  meaning TEXT NOT NULL,
  structure TEXT NOT NULL,
  nuance TEXT,
  formation_rules JSONB DEFAULT '[]',
  example_jp TEXT,
  example_en TEXT,
  source_document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  approval_status approval_status_enum NOT NULL DEFAULT 'pending_review',
  membership_tier membership_tier_enum NOT NULL DEFAULT 'free',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (jlpt_level, pattern)
);

CREATE TABLE IF NOT EXISTS public.kanji_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jlpt_level jlpt_level_enum NOT NULL,
  kanji TEXT NOT NULL UNIQUE,
  onyomi TEXT,
  kunyomi TEXT,
  meaning TEXT NOT NULL,
  strokes INT,
  radical TEXT,
  examples JSONB DEFAULT '[]',
  source_document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  approval_status approval_status_enum NOT NULL DEFAULT 'pending_review',
  membership_tier membership_tier_enum NOT NULL DEFAULT 'free',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.reading_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jlpt_level jlpt_level_enum NOT NULL,
  title TEXT NOT NULL,
  passage_jp TEXT NOT NULL,
  passage_en TEXT,
  word_count INT,
  source_document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  approval_status approval_status_enum NOT NULL DEFAULT 'pending_review',
  membership_tier membership_tier_enum NOT NULL DEFAULT 'pro',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.listening_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  jlpt_level jlpt_level_enum NOT NULL,
  title TEXT NOT NULL,
  script_jp TEXT NOT NULL,
  audio_text TEXT NOT NULL,
  audio_storage_path TEXT,
  speakers JSONB DEFAULT '[]',
  source_document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  approval_status approval_status_enum NOT NULL DEFAULT 'pending_review',
  membership_tier membership_tier_enum NOT NULL DEFAULT 'pro',
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.learning_content_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_table TEXT NOT NULL,
  content_id UUID NOT NULL,
  version_number INT NOT NULL,
  changed_by TEXT NOT NULL,
  snapshot JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITIES 20–21: Exam Templates (Free Immutable + Pro/Premium Dynamic)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.exam_templates (
  id TEXT PRIMARY KEY,
  track TEXT NOT NULL CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level jlpt_level_enum NOT NULL,
  title TEXT NOT NULL,
  is_free_immutable BOOLEAN NOT NULL DEFAULT FALSE,
  is_active_locked BOOLEAN NOT NULL DEFAULT FALSE,
  membership_tier membership_tier_enum NOT NULL DEFAULT 'free',
  duration_minutes INT NOT NULL DEFAULT 60,
  total_points INT NOT NULL DEFAULT 180,
  passing_score INT NOT NULL DEFAULT 95,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.exam_template_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id TEXT NOT NULL REFERENCES public.exam_templates(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES public.question_bank(id) ON DELETE RESTRICT,
  section_id TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE (template_id, question_id)
);

-- ============================================================================
-- ENTITIES 22–24: Competitor Intelligence Module
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.competitor_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,
  website_url TEXT NOT NULL,
  focus_areas TEXT[] NOT NULL DEFAULT '{}',
  public_pricing_summary TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.competitor_observations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  competitor_id UUID NOT NULL REFERENCES public.competitor_profiles(id) ON DELETE CASCADE,
  observation_type TEXT NOT NULL CHECK (observation_type IN ('feature_release', 'pricing_change', 'mock_exam_update', 'study_roadmap', 'learning_module')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  source_url TEXT NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.competitor_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  report_month TEXT NOT NULL UNIQUE, -- e.g. '2026-11'
  summary TEXT NOT NULL,
  feature_gaps JSONB DEFAULT '[]',
  recommendations JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ENTITIES 25–28: Teacher Approvals, Publishing, Entitlements, Student Progress
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.teacher_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id TEXT NOT NULL REFERENCES public.question_bank(id) ON DELETE CASCADE,
  teacher_email TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('approved', 'rejected', 'edited', 'requested_regeneration', 'reassigned', 'archived')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.publishing_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  version_number INT NOT NULL,
  published_by TEXT NOT NULL,
  target_tiers membership_tier_enum[] NOT NULL DEFAULT '{pro,premium}',
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.membership_entitlements (
  tier membership_tier_enum PRIMARY KEY,
  allows_fixed_free_templates BOOLEAN NOT NULL DEFAULT TRUE,
  allows_new_approved_questions BOOLEAN NOT NULL DEFAULT FALSE,
  allows_expanded_libraries BOOLEAN NOT NULL DEFAULT FALSE,
  allows_adaptive_mock_exams BOOLEAN NOT NULL DEFAULT FALSE,
  allows_ai_explanations BOOLEAN NOT NULL DEFAULT FALSE,
  allows_weakness_revision BOOLEAN NOT NULL DEFAULT FALSE,
  monthly_ai_tutor_quota INT NOT NULL DEFAULT 5,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.student_learning_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  jlpt_level jlpt_level_enum NOT NULL,
  weak_categories JSONB DEFAULT '[]',
  weak_grammar_patterns JSONB DEFAULT '[]',
  weak_vocabulary_terms JSONB DEFAULT '[]',
  weak_kanji_chars JSONB DEFAULT '[]',
  recommended_srs_cards JSONB DEFAULT '[]',
  last_exam_id TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, jlpt_level)
);

-- ============================================================================
-- ENTITIES 29–30: AI Usage & Cost Logs + Research Audit Logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID REFERENCES public.research_jobs(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL,
  model_name TEXT NOT NULL,
  input_tokens INT NOT NULL DEFAULT 0,
  output_tokens INT NOT NULL DEFAULT 0,
  estimated_cost_usd NUMERIC(10,6) NOT NULL DEFAULT 0,
  latency_ms INT,
  success BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.research_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor TEXT NOT NULL,
  role user_role_enum NOT NULL DEFAULT 'admin',
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('info', 'success', 'warning', 'error')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_qb_level_status ON public.question_bank (jlpt_level, approval_status, membership_tier);
CREATE INDEX IF NOT EXISTS idx_qb_embedding ON public.question_bank USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);
CREATE INDEX IF NOT EXISTS idx_docs_embedding ON public.research_documents USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON public.research_jobs (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_findings_level ON public.research_findings (jlpt_level, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON public.ai_usage_logs (created_at DESC);

-- ============================================================================
-- SEED DEFAULT MEMBERSHIP ENTITLEMENTS
-- ============================================================================
INSERT INTO public.membership_entitlements (
  tier, allows_fixed_free_templates, allows_new_approved_questions, allows_expanded_libraries,
  allows_adaptive_mock_exams, allows_ai_explanations, allows_weakness_revision, monthly_ai_tutor_quota
) VALUES
  ('free', TRUE, FALSE, FALSE, FALSE, FALSE, FALSE, 5),
  ('pro', TRUE, TRUE, TRUE, FALSE, TRUE, FALSE, 100),
  ('premium', TRUE, TRUE, TRUE, TRUE, TRUE, TRUE, 1000)
ON CONFLICT (tier) DO NOTHING;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
ALTER TABLE public.question_bank ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.research_audit_logs ENABLE ROW LEVEL SECURITY;

-- Public/Student read policy: ONLY approved questions are visible
DROP POLICY IF EXISTS qb_student_read_approved ON public.question_bank;
CREATE POLICY qb_student_read_approved ON public.question_bank
  FOR SELECT
  USING (approval_status = 'approved');
