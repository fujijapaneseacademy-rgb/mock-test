# Fuji Japanese Academy — Complete Repository Audit

> **Audit Date:** 2026-11-25  
> **Scope:** Full-stack inspection of `fuji-japanese-academy` prior to building the Autonomous JLPT Research & Intelligence Engine.  
> **Constraint:** Zero modifications made to existing application code; all existing features remain untouched.

---

## 1. Executive Summary

Fuji Japanese Academy is a **React 19 + TypeScript + Vite 8 + Tailwind CSS v4** single-page application served by an **Express 4 (`tsx server.ts`)** backend. It currently provides a rich, client-first JLPT (N5–N1) and NAT-TEST (5Q–1Q) learning platform with Gemini AI integration, Google Cloud Chirp 3 HD TTS, Google Sign-In, Cashfree Payments, and optional Cloudflare D1/KV cloud sync.

### Key Architectural Findings
1. **No Supabase Integration Yet:** `@supabase/supabase-js` is not installed, and there is no PostgreSQL/Supabase connection in `server.ts` or `src/`. Cloud persistence currently uses **Cloudflare D1 + Workers KV** (`/api/cloud/load`, `/api/cloud/sync`) with **client-side `localStorage`** (`src/utils/securityStorage.ts`) as the primary runtime store.
2. **Strong Reusable AI & Question-Bank Foundations:** `server.ts` already integrates `@google/genai` (`^3.6.0`), structured JSON schemas, `QuestionBankItem` with `approvalStatus` (`draft | ai_generated | pending_review | approved | rejected`), and `TeacherPortalView.tsx` already has a **Question Approval Inbox** (`review` tab).
3. **Client-Side Role Switching & State:** Roles (`student | teacher | admin`) are currently switched client-side via `Navbar.tsx` and persisted in `localStorage` (`loadUserRole` / `saveUserRole`) without server-side RBAC/JWT enforcement.
4. **No Autonomous Research Pipeline:** There are no background workers, scheduled crawlers/discovery jobs, source-whitelisting/copyright compliance engines, pattern-mining pipelines, deduplication/similarity checks, or multi-agent validation workflows.

---

## 2. Subsystem-by-Subsystem Audit

| Domain | Current Implementation | Key Files | Status |
| :--- | :--- | :--- | :--- |
| **Mock Examination System** | Full timed-exam & study-research modes, sectional cutoff rules (JLPT & NAT-TEST), AI diagnostics, custom exam builder | `src/components/MockExamView.tsx`, `src/components/MockExamGeneratorView.tsx`, `src/components/DiagnosticReportView.tsx`, `src/components/ExamResearchDrawer.tsx` | **Production UI / Static + AI** |
| **JLPT N5–N1** | 5 static mock exams (`exam-n5-01` to `exam-n1-01`), readiness guides, and past-exam-style archive | `src/data/mockExamsData.ts`, `src/data/jlptReadinessData.ts` | **Static + Gemini Generator** |
| **NAT-TEST (5Q–1Q)** | Dedicated NAT-TEST track with 5Q–1Q level selector and 5Q–1Q mock exams | `src/data/natTestExamsData.ts`, `src/App.tsx` | **Static + AI Research Drawer** |
| **Vocabulary & SRS** | SuperMemo SM-2 spaced repetition engine, 16 initial SRS cards, pitch accent & example sentences | `src/utils/srsEngine.ts`, `src/data/srsCardsData.ts`, `src/components/SRSFlashcardView.tsx`, `src/components/StudyDeckView.tsx` | **Client-side SM-2 + Static Seed** |
| **Grammar** | 24 grammar items across N5–N1 with formation rules, nuance notes, and reference view | `src/data/studyMaterialsData.ts`, `src/components/GrammarReferenceView.tsx` | **Static Seed + AI Deconstruct** |
| **Kanji** | 14 kanji items + traceable kanji stroke data, stroke animator, and interactive canvas tracing | `src/data/studyMaterialsData.ts`, `src/data/kanjiStrokeData.ts`, `src/components/KanjiStrokeAnimator.tsx`, `src/components/KanjiTraceView.tsx` | **Static Seed** |
| **Reading & Listening** | Reading passages (`readingPassage`), listening scripts (`listeningScript`, `audioText`), Google Cloud Chirp 3 HD TTS (`/api/tts`) with disk cache & Web Speech fallback, Speaking & Drills Hub | `src/utils/audioSpeech.ts`, `src/components/SpeakingAndDrillsHub.tsx`, `server.ts` (`/api/tts`) | **Working (TTS + Web Speech)** |
| **Gemini Integration** | `@google/genai` server-side client in `server.ts` using `gemini-3.8-flash`, `gemini-4-hydrogen`, and `gemini-2.5-flash` across 7 endpoints | `server.ts` (`/api/ai/diagnose`, `/api/ai/research-question`, `/api/ai/generate-variation`, `/api/ai/generate-questions`, `/api/ai/generate-mock-exam`, `/api/ai/speaking-feedback`, `/api/ai/deconstruct`) | **Active (On-demand HTTP)** |
| **Express Backend** | Single-file Express 4 server (`1,507` lines) serving Vite middleware in dev, static `dist/` in prod, and 16 API routes | `server.ts`, `package.json` | **Monolithic `server.ts`** |
| **Database / Cloud Sync** | No Supabase. Uses Cloudflare D1 (`user_progress`, `users` tables) + Workers KV via REST API, plus XOR-obfuscated `localStorage` | `server.ts` (`/api/cloud/status`, `/api/cloud/load`, `/api/cloud/sync`), `src/utils/cloudSync.ts`, `src/utils/securityStorage.ts` | **Cloudflare D1/KV + localStorage** |
| **Authentication** | Google Sign-In / One Tap verified via `oauth2.googleapis.com/tokeninfo` + optional Cloudflare Turnstile (`/api/verify-turnstile`). No session cookies/JWTs; role is client-side | `server.ts` (`/api/auth/google`), `src/components/GoogleSignInButton.tsx`, `src/components/Navbar.tsx` | **Tokeninfo Only / No RBAC** |
| **Subscription & Payments** | 14-day free trial calculation + Cashfree PG (`/api/cashfree/create-order`, `/api/cashfree/verify`) with sandbox/simulation fallback | `src/components/CashfreeModal.tsx`, `src/utils/currency.ts`, `src/utils/securityStorage.ts`, `server.ts` | **Working (Sandbox/Live)** |
| **Student Dashboard** | Readiness radar, SRS metrics, daily goal card, weekly analytics chart, mistake notebook, revision planner, career hub | `src/components/DashboardView.tsx`, `src/components/MistakeNotebookView.tsx`, `src/components/RevisionPlannerView.tsx`, `src/components/CareerAndGlobalHub.tsx` | **Working (Client State)** |
| **Teacher Dashboard** | Batch analytics, student intervention alerts, **Question Approval Inbox** (`ai_generated` / `pending_review` → `approved` / `rejected`), class guidance notes | `src/components/TeacherPortalView.tsx`, `src/data/questionBankData.ts` | **Working (Local State Only)** |
| **Admin Dashboard** | Question Bank manager (12 seed items), AI Question Generator UI (`/api/ai/generate-questions`), Mock Exam Builder, Batch overview, 8-stage Admissions CRM, Audit Logs | `src/components/AdminPortalView.tsx` | **Working (Local State Only)** |

---

## 3. Existing Reusable Components & Assets

These existing modules can be **reused directly** by the Autonomous JLPT Research & Intelligence Engine without rewriting core UI or types:

1. **Data Contracts (`src/types/index.ts`)**:
   - `QuestionBankItem`, `QuestionApprovalStatus` (`draft | ai_generated | pending_review | approved | rejected`), `QuestionResearchData`, `DistractorAnalysisItem`, `ExamQuestion`, `SRSCard`, `GrammarItem`, `KanjiItem`, `AuditLogEntry`.
2. **Teacher Review UI (`src/components/TeacherPortalView.tsx`)**:
   - The `review` tab already filters `questionBank` for `ai_generated` and `pending_review`, displays `readingPassage`, `options`, `correctIndex`, `explanation`, and pronunciation audio check, and provides `Approve for Live Exams` / `Reject` actions.
3. **AI Research Drawer (`src/components/ExamResearchDrawer.tsx`)**:
   - Already renders `QuestionResearchData` (grammar formula, syntax breakdown, distractor analysis, learner traps, and variation drills).
4. **Admin Question Bank & Generator (`src/components/AdminPortalView.tsx`)**:
   - Already supports filtering/editing `QuestionBankItem[]` and logging `AuditLogEntry`.
5. **TTS & Audio Pipeline (`server.ts` `/api/tts` + `src/utils/audioSpeech.ts`)**:
   - Multi-speaker Chirp 3 HD synthesis with disk caching can be reused for validating/generating listening-comprehension audio.
6. **Gemini Client (`@google/genai` in `server.ts`)**:
   - Already configured with `GEMINI_API_KEY` and JSON schema enforcement (`responseMimeType: 'application/json'`, `responseSchema`).

---

## 4. Missing Backend Functionality (Gaps for Autonomous Research Engine)

1. **Supabase PostgreSQL Client & Persistence Layer:**
   - No `@supabase/supabase-js` or `pg` driver. `questionBank`, `auditLogs`, `batches`, and `alerts` live only in browser `localStorage` and are never shared between Admin, Teacher, and Student browsers.
2. **Server-Side Authentication, Sessions & RBAC Middleware:**
   - `/api/auth/google` returns a user object to the frontend but issues no signed JWT/session cookie. Teacher approval endpoints and Admin research triggers require server-side role verification (`requireRole('teacher' | 'admin')`).
3. **Permitted Resource Discovery & Ingestion Pipeline:**
   - No domain allowlist registry, `robots.txt` / license checker, HTTP fetcher with rate limiting, or HTML/PDF/JSON parser for permitted open JLPT/Japanese linguistic resources (e.g., JLPT official sample pages, JMdict/KANJIDIC2 CC-BY-SA, Tatoeba CC-BY, NHK Easy / Wiktionary / CC-licensed corpora).
4. **Autonomous Multi-Agent Orchestrator & Job Queue:**
   - No job queue, cron/Cloud Scheduler trigger, or state machine to run the 7 research agents asynchronously without blocking Express HTTP requests.
5. **Deduplication & Copyright Similarity Guard:**
   - No vector embeddings (`pgvector`) or n-gram/cosine similarity check to guarantee generated questions are original and do not copy copyrighted past JLPT exam text verbatim.
6. **Japanese Linguistic Validation Engine:**
   - No automated validator checking JLPT-level kanji/vocabulary coverage, furigana alignment, unambiguous single-correct-answer logic, and 4-option distractor quality before questions reach the Teacher Approval Inbox.
7. **Server-Side Teacher Approval & Live Exam Sync API:**
   - Teacher approvals currently mutate React state in `App.tsx` (`localStorage`). Approved questions must be persisted in Supabase and dynamically served to Student Mock Exams and SRS decks.

---

## 5. Security & Copyright Requirements

### Security Requirements
- **RBAC & Auth Enforcement:** Replace client-only role switching for privileged actions with Supabase Auth / verified Google ID Token → server-issued session or Supabase JWT + Row-Level Security (RLS) policies (`student`, `teacher`, `admin`).
- **API Key Isolation:** `GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_SEARCH_API_KEY`, and `GOOGLE_TTS_API_KEY` must remain strictly server-side (never `VITE_*`).
- **Webhook & Cron Authentication:** Scheduled Cloud Scheduler / Cloud Tasks triggers to Express/Cloud Run endpoints must verify OIDC tokens or a shared HMAC/bearer secret.
- **SSRF Protection on Resource Discovery:** The Discovery Agent must only fetch URLs matching an explicit **Domain & License Allowlist** in Supabase, block private/internal IP ranges (`127.0.0.0/8`, `169.254.169.254`, `10.0.0.0/8`), and enforce response size/timeout limits.
- **Prompt Injection Defense:** External web/corpus text ingested by agents must be treated as untrusted data (delimited in prompts, stripped of executable/instructional markup, and validated via strict JSON schemas).

### Copyright & Licensing Requirements
- **Strict Permitted-Source Policy:** Official JLPT past papers (JEES / Japan Foundation) are copyrighted. The engine **must never** scrape or redistribute copyrighted test booklets, pirated PDFs, or proprietary textbook databases.
- **Allowed Source Categories:**
  1. **Official Public Sample Questions:** Publicly published sample pages from `jlpt.jp` (for pattern/structure analysis only, never verbatim redistribution).
  2. **Open-Licensed Linguistic Datasets:** JMdict / KANJIDIC2 (EDRDG CC-BY-SA 4.0), Tatoeba (CC-BY 2.0), Tanaka Corpus, Wikipedia/Wiktionary (CC-BY-SA), Aozora Bunko (public domain).
  3. **Custom / Academy-Owned Materials:** Teacher-authored notes and existing Fuji Academy curricula.
- **Originality & Anti-Verbatim Gate:** Every generated question must pass a **Copyright & Similarity Check** (both lexical Jaccard/n-gram overlap and `pgvector` cosine similarity `< 0.80` against ingested source passages) before entering `pending_review`.
- **Attribution & Provenance:** Every extracted vocabulary/grammar/question record must store `source_id`, `license_type`, and `provenance_url` in Supabase for auditability.
