-- ============================================================================
-- FUJI JAPANESE ACADEMY
-- Autonomous JLPT Research & Content Intelligence Platform
-- Cloudflare D1 (SQLite) Migration: 30 Intelligence Entities + scheduler_config
-- Note: Existing `users` and `user_progress` tables are left untouched.
-- ============================================================================

-- ============================================================================
-- ENTITY 1: research_sources
-- ============================================================================
CREATE TABLE IF NOT EXISTS research_sources (
  id TEXT PRIMARY KEY,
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
  last_checked_at TEXT,
  last_modified_at TEXT,
  reliability_score REAL NOT NULL DEFAULT 0.90 CHECK (reliability_score BETWEEN 0 AND 1),
  monitoring_frequency TEXT NOT NULL DEFAULT 'daily' CHECK (monitoring_frequency IN ('daily', 'weekly', 'monthly', 'pre_exam', 'manual')),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 2: source_permissions
-- ============================================================================
CREATE TABLE IF NOT EXISTS source_permissions (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES research_sources(id) ON DELETE CASCADE,
  robots_txt_allowed INTEGER NOT NULL DEFAULT 1 CHECK (robots_txt_allowed IN (0, 1)),
  allows_pdf_download INTEGER NOT NULL DEFAULT 0 CHECK (allows_pdf_download IN (0, 1)),
  allows_text_extraction INTEGER NOT NULL DEFAULT 1 CHECK (allows_text_extraction IN (0, 1)),
  allows_derivative_questions INTEGER NOT NULL DEFAULT 1 CHECK (allows_derivative_questions IN (0, 1)),
  attribution_required INTEGER NOT NULL DEFAULT 1 CHECK (attribution_required IN (0, 1)),
  attribution_text TEXT,
  verified_by TEXT,
  verified_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 3: research_jobs
-- ============================================================================
CREATE TABLE IF NOT EXISTS research_jobs (
  id TEXT PRIMARY KEY,
  job_type TEXT NOT NULL CHECK (job_type IN ('daily', 'weekly', 'monthly', 'pre_exam', 'manual', 'competitor_scan')),
  target_level TEXT DEFAULT 'N5' CHECK (target_level IS NULL OR target_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'running', 'completed', 'failed', 'paused', 'cancelled')),
  current_agent TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  max_retries INTEGER NOT NULL DEFAULT 3,
  sources_checked INTEGER NOT NULL DEFAULT 0,
  documents_discovered INTEGER NOT NULL DEFAULT 0,
  documents_processed INTEGER NOT NULL DEFAULT 0,
  findings_generated INTEGER NOT NULL DEFAULT 0,
  questions_drafted INTEGER NOT NULL DEFAULT 0,
  questions_validated INTEGER NOT NULL DEFAULT 0,
  questions_rejected INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  error_message TEXT,
  triggered_by TEXT NOT NULL DEFAULT 'scheduler',
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 4: research_documents
-- ============================================================================
CREATE TABLE IF NOT EXISTS research_documents (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES research_sources(id) ON DELETE CASCADE,
  job_id TEXT REFERENCES research_jobs(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  document_type TEXT NOT NULL DEFAULT 'html' CHECK (document_type IN ('html', 'pdf', 'rss', 'api_json', 'admin_upload')),
  license_info TEXT NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  raw_text TEXT NOT NULL,
  storage_path TEXT,
  publication_date TEXT,
  current_version INTEGER NOT NULL DEFAULT 1,
  processing_status TEXT NOT NULL DEFAULT 'ingested' CHECK (processing_status IN ('ingested', 'processing', 'processed', 'failed', 'duplicate')),
  content_categories TEXT NOT NULL DEFAULT '[]',
  embedding TEXT,
  extracted_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (source_id, checksum_sha256)
);

-- ============================================================================
-- ENTITY 5: research_document_versions
-- ============================================================================
CREATE TABLE IF NOT EXISTS research_document_versions (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES research_documents(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  checksum_sha256 TEXT NOT NULL,
  diff_summary TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (document_id, version_number)
);

-- ============================================================================
-- ENTITY 6: extracted_content
-- ============================================================================
CREATE TABLE IF NOT EXISTS extracted_content (
  id TEXT PRIMARY KEY,
  document_id TEXT NOT NULL REFERENCES research_documents(id) ON DELETE CASCADE,
  jlpt_level TEXT CHECK (jlpt_level IS NULL OR jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  content_type TEXT NOT NULL CHECK (content_type IN ('vocabulary', 'kanji', 'grammar', 'reading_passage', 'listening_script', 'question_structure', 'table', 'announcement')),
  structured_payload TEXT NOT NULL DEFAULT '{}',
  extraction_method TEXT NOT NULL DEFAULT 'gemini-3.8-flash',
  ocr_used INTEGER NOT NULL DEFAULT 0 CHECK (ocr_used IN (0, 1)),
  confidence_score REAL DEFAULT 0.900,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 7: research_findings
-- ============================================================================
CREATE TABLE IF NOT EXISTS research_findings (
  id TEXT PRIMARY KEY,
  job_id TEXT REFERENCES research_jobs(id) ON DELETE SET NULL,
  document_id TEXT REFERENCES research_documents(id) ON DELETE SET NULL,
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  finding_type TEXT NOT NULL CHECK (finding_type IN ('official_update', 'pattern_shift', 'coverage_gap', 'new_vocabulary', 'new_grammar', 'new_kanji', 'difficulty_insight')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  evidence_type TEXT NOT NULL DEFAULT 'observed_fact' CHECK (evidence_type IN ('observed_fact', 'ai_estimate')),
  source_url TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 8: jlpt_topic_intelligence
-- ============================================================================
CREATE TABLE IF NOT EXISTS jlpt_topic_intelligence (
  id TEXT PRIMARY KEY,
  track TEXT NOT NULL DEFAULT 'jlpt' CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  topic_category TEXT NOT NULL,
  topic_name TEXT NOT NULL,
  observed_document_count INTEGER NOT NULL DEFAULT 0,
  current_academy_coverage INTEGER NOT NULL DEFAULT 0,
  coverage_gap_score REAL NOT NULL DEFAULT 0,
  difficulty_rating TEXT DEFAULT 'standard',
  avg_solving_seconds INTEGER DEFAULT 60,
  distractor_patterns TEXT DEFAULT '[]',
  contextual_notes TEXT,
  is_ai_estimate INTEGER NOT NULL DEFAULT 0 CHECK (is_ai_estimate IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (track, jlpt_level, topic_category, topic_name)
);

-- ============================================================================
-- ENTITY 9: jlpt_question_blueprints
-- ============================================================================
CREATE TABLE IF NOT EXISTS jlpt_question_blueprints (
  id TEXT PRIMARY KEY,
  track TEXT NOT NULL DEFAULT 'jlpt' CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  category TEXT NOT NULL,
  mondai_label TEXT NOT NULL,
  prompt_template TEXT NOT NULL,
  option_count INTEGER NOT NULL DEFAULT 4,
  estimated_seconds INTEGER NOT NULL DEFAULT 45,
  difficulty_band TEXT NOT NULL DEFAULT 'standard',
  distractor_rules TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (track, jlpt_level, category, mondai_label)
);

-- ============================================================================
-- ENTITY 10: question_bank
-- ============================================================================
CREATE TABLE IF NOT EXISTS question_bank (
  id TEXT PRIMARY KEY,
  job_id TEXT REFERENCES research_jobs(id) ON DELETE SET NULL,
  blueprint_id TEXT REFERENCES jlpt_question_blueprints(id) ON DELETE SET NULL,
  track TEXT NOT NULL DEFAULT 'jlpt' CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  category TEXT NOT NULL,
  mondai_label TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'standard' CHECK (difficulty IN ('foundation', 'standard', 'challenging', 'mastery')),
  prompt TEXT NOT NULL,
  prompt_furigana TEXT,
  reading_passage TEXT,
  listening_script TEXT,
  audio_text TEXT,
  audio_storage_path TEXT,
  options TEXT NOT NULL DEFAULT '[]',
  correct_index INTEGER NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation TEXT NOT NULL,
  incorrect_option_explanations TEXT DEFAULT '[]',
  vocabulary_mappings TEXT DEFAULT '[]',
  grammar_mappings TEXT DEFAULT '[]',
  kanji_mappings TEXT DEFAULT '[]',
  source_references TEXT DEFAULT '[]',
  generation_model TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
  generated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (validation_status IN ('pending', 'passed', 'failed')),
  approval_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected', 'archived')),
  membership_tier TEXT NOT NULL DEFAULT 'pro' CHECK (membership_tier IN ('free', 'pro', 'premium')),
  version INTEGER NOT NULL DEFAULT 1,
  published_at TEXT,
  research_data TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  embedding TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 11: question_versions
-- ============================================================================
CREATE TABLE IF NOT EXISTS question_versions (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  snapshot TEXT NOT NULL DEFAULT '{}',
  changed_by TEXT NOT NULL,
  change_reason TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (question_id, version_number)
);

-- ============================================================================
-- ENTITY 12: question_validations
-- Note: question_id intentionally omits a strict FK to question_bank(id) so
-- rejected/unpersisted validation audits (e.g. TEST-INVALID-1) log cleanly.
-- ============================================================================
CREATE TABLE IF NOT EXISTS question_validations (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL,
  validator_model TEXT NOT NULL,
  grammar_ok INTEGER NOT NULL CHECK (grammar_ok IN (0, 1)),
  vocab_ok INTEGER NOT NULL CHECK (vocab_ok IN (0, 1)),
  kanji_readings_ok INTEGER NOT NULL CHECK (kanji_readings_ok IN (0, 1)),
  hiragana_katakana_ok INTEGER NOT NULL CHECK (hiragana_katakana_ok IN (0, 1)),
  naturalness_score REAL NOT NULL,
  answer_unambiguous INTEGER NOT NULL CHECK (answer_unambiguous IN (0, 1)),
  distractor_quality_score REAL NOT NULL,
  explanation_accurate INTEGER NOT NULL CHECK (explanation_accurate IN (0, 1)),
  jlpt_level_suitable INTEGER NOT NULL CHECK (jlpt_level_suitable IN (0, 1)),
  duplicate_similarity REAL NOT NULL DEFAULT 0,
  copyright_similarity REAL NOT NULL DEFAULT 0,
  overall_confidence REAL NOT NULL,
  passed INTEGER NOT NULL CHECK (passed IN (0, 1)),
  issues TEXT DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 13: question_review_queue
-- ============================================================================
CREATE TABLE IF NOT EXISTS question_review_queue (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL UNIQUE REFERENCES question_bank(id) ON DELETE CASCADE,
  assigned_teacher_email TEXT,
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_review', 'regeneration_requested', 'completed')),
  validation_warnings TEXT DEFAULT '[]',
  duplicate_warnings TEXT DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITIES 14-19: Content Libraries & Versioning
-- ============================================================================
CREATE TABLE IF NOT EXISTS vocabulary_library (
  id TEXT PRIMARY KEY,
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  term TEXT NOT NULL,
  reading TEXT NOT NULL,
  romaji TEXT,
  meaning TEXT NOT NULL,
  pitch_accent TEXT,
  part_of_speech TEXT,
  example_jp TEXT,
  example_en TEXT,
  source_document_id TEXT REFERENCES research_documents(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected', 'archived')),
  membership_tier TEXT NOT NULL DEFAULT 'free' CHECK (membership_tier IN ('free', 'pro', 'premium')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (jlpt_level, term, reading)
);

CREATE TABLE IF NOT EXISTS grammar_library (
  id TEXT PRIMARY KEY,
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  pattern TEXT NOT NULL,
  reading TEXT,
  meaning TEXT NOT NULL,
  structure TEXT NOT NULL,
  nuance TEXT,
  formation_rules TEXT DEFAULT '[]',
  example_jp TEXT,
  example_en TEXT,
  source_document_id TEXT REFERENCES research_documents(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected', 'archived')),
  membership_tier TEXT NOT NULL DEFAULT 'free' CHECK (membership_tier IN ('free', 'pro', 'premium')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (jlpt_level, pattern)
);

CREATE TABLE IF NOT EXISTS kanji_library (
  id TEXT PRIMARY KEY,
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  kanji TEXT NOT NULL UNIQUE,
  onyomi TEXT,
  kunyomi TEXT,
  meaning TEXT NOT NULL,
  strokes INTEGER,
  radical TEXT,
  examples TEXT DEFAULT '[]',
  source_document_id TEXT REFERENCES research_documents(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected', 'archived')),
  membership_tier TEXT NOT NULL DEFAULT 'free' CHECK (membership_tier IN ('free', 'pro', 'premium')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS reading_library (
  id TEXT PRIMARY KEY,
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  title TEXT NOT NULL,
  passage_jp TEXT NOT NULL,
  passage_en TEXT,
  word_count INTEGER,
  source_document_id TEXT REFERENCES research_documents(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected', 'archived')),
  membership_tier TEXT NOT NULL DEFAULT 'pro' CHECK (membership_tier IN ('free', 'pro', 'premium')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS listening_library (
  id TEXT PRIMARY KEY,
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  title TEXT NOT NULL,
  script_jp TEXT NOT NULL,
  audio_text TEXT NOT NULL,
  audio_storage_path TEXT,
  speakers TEXT DEFAULT '[]',
  source_document_id TEXT REFERENCES research_documents(id) ON DELETE SET NULL,
  approval_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (approval_status IN ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected', 'archived')),
  membership_tier TEXT NOT NULL DEFAULT 'pro' CHECK (membership_tier IN ('free', 'pro', 'premium')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS learning_content_versions (
  id TEXT PRIMARY KEY,
  content_table TEXT NOT NULL,
  content_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  changed_by TEXT NOT NULL,
  snapshot TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITIES 20-21: Exam Templates (Free Immutable + Pro/Premium Dynamic)
-- ============================================================================
CREATE TABLE IF NOT EXISTS exam_templates (
  id TEXT PRIMARY KEY,
  track TEXT NOT NULL CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  title TEXT NOT NULL,
  is_free_immutable INTEGER NOT NULL DEFAULT 0 CHECK (is_free_immutable IN (0, 1)),
  is_active_locked INTEGER NOT NULL DEFAULT 0 CHECK (is_active_locked IN (0, 1)),
  membership_tier TEXT NOT NULL DEFAULT 'free' CHECK (membership_tier IN ('free', 'pro', 'premium')),
  duration_minutes INTEGER NOT NULL DEFAULT 60,
  total_points INTEGER NOT NULL DEFAULT 180,
  passing_score INTEGER NOT NULL DEFAULT 95,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS exam_template_questions (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL REFERENCES exam_templates(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES question_bank(id) ON DELETE RESTRICT,
  section_id TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  UNIQUE (template_id, question_id)
);

-- ============================================================================
-- ENTITIES 22-24: Competitor Intelligence Module
-- ============================================================================
CREATE TABLE IF NOT EXISTS competitor_profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  website_url TEXT NOT NULL,
  focus_areas TEXT NOT NULL DEFAULT '[]',
  public_pricing_summary TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS competitor_observations (
  id TEXT PRIMARY KEY,
  competitor_id TEXT NOT NULL REFERENCES competitor_profiles(id) ON DELETE CASCADE,
  observation_type TEXT NOT NULL CHECK (observation_type IN ('feature_release', 'pricing_change', 'mock_exam_update', 'study_roadmap', 'learning_module')),
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  source_url TEXT NOT NULL,
  observed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS competitor_reports (
  id TEXT PRIMARY KEY,
  report_month TEXT NOT NULL UNIQUE,
  summary TEXT NOT NULL,
  feature_gaps TEXT DEFAULT '[]',
  recommendations TEXT DEFAULT '[]',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITIES 25-28: Teacher Approvals, Publishing, Entitlements, Student Progress
-- ============================================================================
CREATE TABLE IF NOT EXISTS teacher_approvals (
  id TEXT PRIMARY KEY,
  question_id TEXT NOT NULL REFERENCES question_bank(id) ON DELETE CASCADE,
  teacher_email TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('approved', 'rejected', 'edited', 'requested_regeneration', 'reassigned', 'archived')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS publishing_events (
  id TEXT PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  version_number INTEGER NOT NULL,
  published_by TEXT NOT NULL,
  target_tiers TEXT NOT NULL DEFAULT '["pro","premium"]',
  published_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS membership_entitlements (
  tier TEXT PRIMARY KEY CHECK (tier IN ('free', 'pro', 'premium')),
  allows_fixed_free_templates INTEGER NOT NULL DEFAULT 1 CHECK (allows_fixed_free_templates IN (0, 1)),
  allows_new_approved_questions INTEGER NOT NULL DEFAULT 0 CHECK (allows_new_approved_questions IN (0, 1)),
  allows_expanded_libraries INTEGER NOT NULL DEFAULT 0 CHECK (allows_expanded_libraries IN (0, 1)),
  allows_adaptive_mock_exams INTEGER NOT NULL DEFAULT 0 CHECK (allows_adaptive_mock_exams IN (0, 1)),
  allows_ai_explanations INTEGER NOT NULL DEFAULT 0 CHECK (allows_ai_explanations IN (0, 1)),
  allows_weakness_revision INTEGER NOT NULL DEFAULT 0 CHECK (allows_weakness_revision IN (0, 1)),
  monthly_ai_tutor_quota INTEGER NOT NULL DEFAULT 5,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS student_learning_progress (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  jlpt_level TEXT NOT NULL CHECK (jlpt_level IN ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q')),
  weak_categories TEXT DEFAULT '[]',
  weak_grammar_patterns TEXT DEFAULT '[]',
  weak_vocabulary_terms TEXT DEFAULT '[]',
  weak_kanji_chars TEXT DEFAULT '[]',
  recommended_srs_cards TEXT DEFAULT '[]',
  last_exam_id TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (user_id, jlpt_level)
);

-- ============================================================================
-- ENTITIES 29-30: AI Usage & Cost Logs + Research Audit Logs
-- ============================================================================
CREATE TABLE IF NOT EXISTS ai_usage_logs (
  id TEXT PRIMARY KEY,
  job_id TEXT REFERENCES research_jobs(id) ON DELETE SET NULL,
  agent_name TEXT NOT NULL,
  model_name TEXT NOT NULL,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  latency_ms INTEGER,
  success INTEGER NOT NULL DEFAULT 1 CHECK (success IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS research_audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('student', 'teacher', 'admin')),
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('info', 'success', 'warning', 'error')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- ENTITY 31: scheduler_config
-- ============================================================================
CREATE TABLE IF NOT EXISTS scheduler_config (
  id TEXT PRIMARY KEY,
  paused INTEGER NOT NULL DEFAULT 0 CHECK (paused IN (0, 1)),
  daily_enabled INTEGER NOT NULL DEFAULT 1 CHECK (daily_enabled IN (0, 1)),
  weekly_enabled INTEGER NOT NULL DEFAULT 1 CHECK (weekly_enabled IN (0, 1)),
  monthly_enabled INTEGER NOT NULL DEFAULT 1 CHECK (monthly_enabled IN (0, 1)),
  pre_exam_enabled INTEGER NOT NULL DEFAULT 1 CHECK (pre_exam_enabled IN (0, 1)),
  target_exam_date TEXT NOT NULL DEFAULT '2026-12-06',
  last_daily_run_at TEXT,
  last_weekly_run_at TEXT,
  last_monthly_run_at TEXT,
  last_pre_exam_run_at TEXT,
  monthly_budget_usd REAL NOT NULL DEFAULT 25.0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- ============================================================================
-- INDEXES
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_qb_level_status ON question_bank (jlpt_level, approval_status, membership_tier);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON research_jobs (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_findings_level ON research_findings (jlpt_level, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_created ON ai_usage_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_qv_question ON question_validations (question_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON research_audit_logs (created_at DESC);

-- ============================================================================
-- IDEMPOTENT DEFAULT SEEDS
-- ============================================================================
INSERT INTO membership_entitlements (
  tier, allows_fixed_free_templates, allows_new_approved_questions, allows_expanded_libraries,
  allows_adaptive_mock_exams, allows_ai_explanations, allows_weakness_revision, monthly_ai_tutor_quota
) VALUES
  ('free', 1, 0, 0, 0, 0, 0, 5),
  ('pro', 1, 1, 1, 0, 1, 0, 100),
  ('premium', 1, 1, 1, 1, 1, 1, 1000)
ON CONFLICT (tier) DO NOTHING;

INSERT INTO scheduler_config (
  id, paused, daily_enabled, weekly_enabled, monthly_enabled, pre_exam_enabled,
  target_exam_date, last_daily_run_at, last_weekly_run_at, last_monthly_run_at, last_pre_exam_run_at, monthly_budget_usd
) VALUES (
  'default', 0, 1, 1, 1, 1, '2026-12-06', NULL, NULL, NULL, NULL, 25.0
)
ON CONFLICT (id) DO NOTHING;
