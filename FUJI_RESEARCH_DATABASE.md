# Fuji Japanese Academy — Research Database Schema & API Specification

## 1. Supabase PostgreSQL + `pgvector` Schema

All tables live in the `public` schema with Row-Level Security (RLS) enabled. Privileged research agents write via the server-side `SUPABASE_SERVICE_ROLE_KEY`; frontend clients read/write only what their `role` permits.

### 1.1 Extensions & Enums

```sql
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TYPE user_role_enum AS ENUM ('student', 'teacher', 'admin');
CREATE TYPE jlpt_level_enum AS ENUM ('N5', 'N4', 'N3', 'N2', 'N1', '5Q', '4Q', '3Q', '2Q', '1Q');
CREATE TYPE approval_status_enum AS ENUM ('draft', 'ai_generated', 'pending_review', 'approved', 'rejected');
CREATE TYPE research_run_status_enum AS ENUM ('queued', 'running', 'completed', 'failed', 'cancelled');
```

### 1.2 Core Tables

#### `users` (Unified Identity & RBAC)
```sql
CREATE TABLE public.users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  google_sub TEXT UNIQUE,
  email TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  avatar_url TEXT,
  role user_role_enum NOT NULL DEFAULT 'student',
  target_level jlpt_level_enum DEFAULT 'N5',
  is_subscribed BOOLEAN NOT NULL DEFAULT FALSE,
  subscription_plan TEXT,
  subscription_expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `research_sources` (Permitted Domain & License Allowlist)
```sql
CREATE TABLE public.research_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  base_url TEXT NOT NULL UNIQUE,
  allowed_domain TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('official_sample', 'open_dictionary', 'open_corpus', 'academy_material')),
  license_type TEXT NOT NULL, -- e.g. 'CC-BY-SA-4.0', 'CC-BY-2.0', 'Public-Domain', 'Academy-Owned'
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  crawl_frequency_hours INT NOT NULL DEFAULT 168,
  last_crawled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `research_runs` (Pipeline Execution Tracking)
```sql
CREATE TABLE public.research_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  triggered_by UUID REFERENCES public.users(id),
  trigger_type TEXT NOT NULL CHECK (trigger_type IN ('manual', 'scheduled', 'webhook')),
  target_level jlpt_level_enum NOT NULL,
  target_categories TEXT[] NOT NULL DEFAULT '{}',
  status research_run_status_enum NOT NULL DEFAULT 'queued',
  current_agent TEXT,
  items_discovered INT NOT NULL DEFAULT 0,
  items_generated INT NOT NULL DEFAULT 0,
  items_validated INT NOT NULL DEFAULT 0,
  items_sent_to_review INT NOT NULL DEFAULT 0,
  error_summary TEXT,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

#### `research_documents` (Ingested Permitted Content + Embeddings)
```sql
CREATE TABLE public.research_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_id UUID NOT NULL REFERENCES public.research_sources(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  title TEXT,
  raw_text TEXT NOT NULL,
  license_verified BOOLEAN NOT NULL DEFAULT FALSE,
  embedding VECTOR(768),
  ingested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (source_id, content_hash)
);

CREATE INDEX idx_research_docs_embedding ON public.research_documents USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);
```

#### `exam_blueprints` (Pattern Analyst Output)
```sql
CREATE TABLE public.exam_blueprints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  track TEXT NOT NULL CHECK (track IN ('jlpt', 'nat_test')),
  level jlpt_level_enum NOT NULL,
  mondai_label TEXT NOT NULL,
  category TEXT NOT NULL,
  structure_rules JSONB NOT NULL,
  distractor_archetypes JSONB NOT NULL,
  sample_count INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (track, level, mondai_label)
);
```

#### `extracted_vocabulary` & `extracted_grammar`
```sql
CREATE TABLE public.extracted_vocabulary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  level jlpt_level_enum NOT NULL,
  term TEXT NOT NULL,
  reading TEXT NOT NULL,
  romaji TEXT,
  meaning TEXT NOT NULL,
  pitch_accent TEXT,
  part_of_speech TEXT,
  example_jp TEXT,
  example_en TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (level, term, reading)
);

CREATE TABLE public.extracted_grammar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_document_id UUID REFERENCES public.research_documents(id) ON DELETE SET NULL,
  level jlpt_level_enum NOT NULL,
  pattern TEXT NOT NULL,
  reading TEXT,
  meaning TEXT NOT NULL,
  structure TEXT NOT NULL,
  nuance TEXT,
  formation_rules JSONB DEFAULT '[]',
  example_jp TEXT,
  example_en TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (level, pattern)
);
```

#### `question_bank` (Unified Live + Pending Review Questions)
```sql
CREATE TABLE public.question_bank (
  id TEXT PRIMARY KEY, -- e.g. 'FJ-N3-G-0142'
  run_id UUID REFERENCES public.research_runs(id) ON DELETE SET NULL,
  track TEXT NOT NULL DEFAULT 'jlpt' CHECK (track IN ('jlpt', 'nat_test')),
  level jlpt_level_enum NOT NULL,
  category TEXT NOT NULL,
  mondai_label TEXT NOT NULL,
  prompt TEXT NOT NULL,
  prompt_furigana TEXT,
  reading_passage TEXT,
  listening_script TEXT,
  audio_text TEXT,
  audio_storage_path TEXT,
  options JSONB NOT NULL, -- array of 4 strings
  correct_index INT NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  explanation TEXT NOT NULL,
  points INT NOT NULL DEFAULT 1,
  rubric_focus TEXT,
  research_data JSONB, -- QuestionResearchData
  approval_status approval_status_enum NOT NULL DEFAULT 'pending_review',
  validation_score NUMERIC(4,3),
  similarity_max_source NUMERIC(4,3),
  similarity_max_bank NUMERIC(4,3),
  author TEXT NOT NULL DEFAULT 'Fuji Research Engine',
  reviewer_id UUID REFERENCES public.users(id),
  reviewer_notes TEXT,
  reviewed_at TIMESTAMPTZ,
  version INT NOT NULL DEFAULT 1,
  tags TEXT[] NOT NULL DEFAULT '{}',
  embedding VECTOR(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_question_bank_status_level ON public.question_bank (approval_status, level, category);
CREATE INDEX idx_question_bank_embedding ON public.question_bank USING ivfflat (embedding vector_cosine_ops) WITH (lists = 50);
```

#### `research_agent_logs` (Observability & Audit Trail)
```sql
CREATE TABLE public.research_agent_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID REFERENCES public.research_runs(id) ON DELETE CASCADE,
  agent_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('info', 'success', 'warning', 'error')),
  message TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 2. Row-Level Security (RLS) Summary

| Table | `student` | `teacher` | `admin` |
| :--- | :--- | :--- | :--- |
| `question_bank` | `SELECT` where `approval_status = 'approved'` | `SELECT` all; `UPDATE` `approval_status`, `reviewer_notes` | Full access |
| `extracted_vocabulary` / `grammar` | `SELECT` (via approved study views) | `SELECT` all | Full access |
| `research_sources` / `runs` / `logs` | No access | `SELECT` summary | Full access |
| `users` | `SELECT`/`UPDATE` own row (excluding `role`) | `SELECT` students in batches | Full access |

---

## 3. Express API Endpoints Specification

All new endpoints are mounted under `/api/research` and `/api/question-bank` and require verified authentication (`requireAuth` + `requireRole`).

### Research Engine Control (Admin / Scheduler)
- `POST /api/research/runs` — Start an autonomous research run (`level`, `categories`, `targetCount`). Protected by `admin` role or Cloud Scheduler OIDC token.
- `GET /api/research/runs` — List recent research runs with status & metrics (`admin` / `teacher`).
- `GET /api/research/runs/:runId` — Get detailed run progress and `research_agent_logs`.
- `GET /api/research/sources` — List permitted `research_sources` allowlist (`admin`).
- `POST /api/research/sources` — Add/toggle a permitted source with license metadata (`admin`).

### Teacher Approval & Question Bank (Teacher / Admin / Student)
- `GET /api/question-bank` — Fetch questions filtered by `level`, `category`, `approval_status`. Students only receive `approved` items.
- `GET /api/question-bank/pending` — Teacher Approval Inbox endpoint returning `pending_review` / `ai_generated` items with `validation_score` and `similarity_max_source` (`teacher` / `admin`).
- `PATCH /api/question-bank/:id/review` — Teacher approves, edits, or rejects a question (`status: 'approved' | 'rejected'`, `reviewerNotes`, optional edited `prompt`/`options`/`explanation`).
- `POST /api/question-bank/:id/promote-srs` — Optionally converts an approved question's target vocabulary/grammar into an `SRSCard` (`teacher` / `admin`).
