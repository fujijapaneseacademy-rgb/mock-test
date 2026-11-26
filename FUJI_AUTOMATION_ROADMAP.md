# Fuji Japanese Academy — Phased Implementation Roadmap

> **Guiding Principle:** Preserve 100% of existing working features. Every phase is additive, feature-flagged, and verified against `npm run lint` (`tsc --noEmit`) and `npm run build` before moving forward.

---

## Phase 0: Repository Audit & Architecture Design (Completed)
- Audited all 16 Express routes, React components, static data modules, auth, Cashfree payments, TTS, and Cloudflare D1/KV sync.
- Designed the 7-Agent Autonomous Research Pipeline, Supabase PostgreSQL + `pgvector` schema, and API contracts.
- **Deliverables:** `FUJI_RESEARCH_AUDIT.md`, `FUJI_INTELLIGENCE_ARCHITECTURE.md`, `FUJI_RESEARCH_DATABASE.md`, `FUJI_AUTOMATION_ROADMAP.md`, `FUJI_API_REQUIREMENTS.md`, `FUJI_IMPLEMENTATION_PROGRESS.md`.

---

## Phase 1: Supabase Foundation & Server-Side RBAC
**Goal:** Establish persistent shared storage and server-verified roles without breaking existing `localStorage` or Cloudflare D1/KV sync.
- Install `@supabase/supabase-js` and configure server-side Supabase client (`server/db/supabase.ts`).
- Apply SQL migrations for `users`, `research_sources`, `research_runs`, `research_documents`, `exam_blueprints`, `extracted_vocabulary`, `extracted_grammar`, `question_bank`, and `research_agent_logs`.
- Seed `question_bank` with the 12 existing `initialQuestionBank` items and `research_sources` with initial permitted CC-BY/public-sample domains.
- Add Express auth/RBAC middleware (`requireAuth`, `requireRole`) while keeping existing guest/demo mode functional for local preview.
- **Verification Gate:** `/api/health` reports `supabaseConfigured: true`; `GET /api/question-bank` returns seeded items; existing student/teacher/admin UIs work identically.

---

## Phase 2: Agents 1–3 (Permitted Discovery, Pattern Analysis & Extraction)
**Goal:** Autonomously discover permitted JLPT/Japanese resources, extract exam blueprints, and populate structured vocabulary & grammar tables.
- Implement `DiscoveryAgent` with strict domain allowlist, `robots.txt` check, SSRF IP guard, SHA-256 deduplication, and `gemini-embedding-001` document indexing.
- Implement `PatternAnalystAgent` (`gemini-3.8-flash`) to maintain `exam_blueprints` for JLPT N5–N1 and NAT-TEST 5Q–1Q.
- Implement `LinguisticExtractorAgent` (`gemini-3.8-flash`) to extract `extracted_vocabulary` and `extracted_grammar`.
- **Verification Gate:** Manual run via `POST /api/research/runs` ingests permitted sample sources and populates `exam_blueprints`, `extracted_vocabulary`, and `extracted_grammar` with zero copyrighted source violations.

---

## Phase 3: Agents 4–6 (Original Generation, Validation & Copyright Guard)
**Goal:** Generate original JLPT N5–N1 practice questions, validate Japanese linguistics, and enforce originality/deduplication thresholds.
- Implement `QuestionGeneratorAgent` (`gemini-4-hydrogen`) using `exam_blueprints` + extracted vocab/grammar to produce full `QuestionBankItem` payloads with `QuestionResearchData`.
- Implement `LinguisticValidatorAgent` (`gemini-3.8-flash`) to score naturalness, JLPT level accuracy, and single-answer unambiguity.
- Implement `OriginalityGuardAgent` (`pgvector` cosine similarity + n-gram Jaccard) to reject near-duplicates (`>= 0.88` vs. `question_bank`) or source-copying (`>= 0.78` vs. `research_documents`).
- **Verification Gate:** Pipeline produces `ready_for_teacher` candidates with `validation_score >= 0.85` and `similarity_max_source < 0.78`.

---

## Phase 4: Agent 7 & Teacher/Admin Portal Integration
**Goal:** Connect the autonomous pipeline to the existing Teacher Approval Inbox and Admin Console.
- Implement `ApprovalDispatchAgent` and `/api/question-bank/pending` + `PATCH /api/question-bank/:id/review`.
- Update `TeacherPortalView.tsx` (`review` tab) to display AI validation score, originality score, and source provenance alongside existing Approve/Reject buttons, backed by Supabase.
- Add a **Research Engine Console** tab in `AdminPortalView.tsx` to trigger runs, inspect `research_agent_logs`, and manage `research_sources`.
- Wire `MockExamView.tsx` / `MockExamGeneratorView.tsx` to pull `approved` questions from Supabase (merged with static `mockExamsData.ts`).
- **Verification Gate:** Teacher approves an AI-generated question in `TeacherPortalView` → it persists in Supabase and immediately appears in Student Mock Exams.

---

## Phase 5: Google Cloud Automation & Production Hardening
**Goal:** Run the Research Engine autonomously on a schedule with observability and cost controls.
- Configure Google Cloud Scheduler (weekly/daily cron) → Cloud Tasks → Cloud Run `/api/research/runs` with OIDC token verification.
- Add per-run token & cost budgets in `research_runs` and automatic Chirp 3 HD TTS audio pre-caching to Supabase Storage for approved listening questions.
- Run end-to-end load, security (SSRF, RBAC, RLS), and regression checks across all existing Academy features.
- **Verification Gate:** Autonomous scheduled run completes end-to-end with teacher notification and zero regression on existing features.
