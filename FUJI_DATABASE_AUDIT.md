# Fuji Japanese Academy — Database, Persistence & Storage Integrity Audit

**Audit Date:** 30 November 2026  
**Target Repository:** `c:\Users\CSC\Downloads\fuji-japanese-academy` (branch `main`, commit `3e991f0`, plus uncommitted working tree changes)  
**Production Deployment Target:** Cloudflare Pages (`https://fuji-academy-app.pages.dev/`, configured via `wrangler.toml`)  
**Audit Scope:** Client-side `localStorage` persistence (`securityStorage.ts`, component storage), Cloudflare D1 & Workers KV, Supabase PostgreSQL + `pgvector` schema/RLS, `data/intelligence-store.json`, and Cloud Sync integrity.  
**Notice:** This is a read-only verification report. **No application source code, database schemas, or live cloud data were modified.** Live credential values are redacted as `[REDACTED]`.

---

## 1. Executive Summary

Fuji Japanese Academy currently operates a **fragmented, split-brain persistence architecture** across four disconnected layers—browser `localStorage`, Cloudflare Workers KV, Cloudflare D1, and an unconfigured/partially-secured Supabase PostgreSQL schema—with **no authoritative relational source of truth for users, subscriptions, payments, exam attempts, or school operations**:

1. **Client-Side False Encryption & Unpersisted Local Silos (`DB-01`, `DB-02`, P0):** `src/utils/securityStorage.ts:3-46` applies a reversible 5-bit XOR mask (`saltCode & 0x1f`) using a hardcoded client constant (`ENCRYPTION_SALT`) and falls back to parsing raw plaintext JSON (`lines 31-33`) (`DB-01`). Meanwhile, authoritative user, exam, mistake, study plan, and operational data—including Admissions CRM leads (`fuji_admissions_crm_leads`), Admin Recycle Bin (`fuji_admin_recycle_bin`), Batches (`fuji_batches_v1`), Teacher Intervention Alerts (`fuji_alerts_v1`), Admin/Teacher Audit Logs (`fuji_audit_logs_v1`), local Question Bank (`fuji_question_bank_v1`), Kana Writing completion (`fuji_kana_completed_v1`), and Currency preference (`fuji_preferred_currency`)—are stored exclusively in browser `localStorage` and **never** synced to D1 or Supabase (`DB-02`).
2. **Missing Core DDL in Repo Migrations (`DB-03`, P0):** `server.ts`, `functions/api/[[path]].ts`, and `netlify/functions/api.ts` all query and upsert into `users` and `user_progress` in Cloudflare D1, yet **zero** SQL migration files anywhere in the repository define `CREATE TABLE users` or `CREATE TABLE user_progress`.
3. **Supabase RLS Disabled on 25 of 30 Tables (`DB-04`, P0):** In `supabase/migrations/001_fuji_intelligence_engine.sql:548-561`, Row-Level Security (RLS) is enabled on only **5 of 30 tables** (leaving 25 tables unprotected), and the sole policy (`qb_student_read_approved`) exposes `pro`/`premium` rows and `correct_index` without checking `membership_tier`.
4. **Unused Supabase Persistence & Missing Env Config (`DB-05`, P1):** `server/db/intelligenceStore.ts:583-589, 2956-3032` only performs fire-and-forget inserts into `ai_usage_logs` and `research_audit_logs` via `SUPABASE_SERVICE_ROLE_KEY`, never reads from Supabase, ignores 28 of 30 tables, and neither `SUPABASE_URL` nor `SUPABASE_SERVICE_ROLE_KEY` exists in `.env` or `.env.example`.
5. **Serverless Runtime Parity Gap & Cloud Sync IDOR (`DB-06`, P1 / `SEC-03`, `PAY-08`, P0):** `functions/api/[[path]].ts` reads `fuji_intelligence_state_v1` only from KV (never D1 intelligence tables) and omits all `POST`/`PATCH` Intelligence mutations (`DB-06`). Across all 3 backends, `GET /api/cloud/load` and `POST /api/cloud/sync` trust arbitrary `userId` values with zero authentication (`SEC-03`), accept unvalidated client JSON (`profile.isSubscribed`, raw HTML in `cards[].exampleJp`), and use blind last-write-wins full-blob replacement without optimistic locking (`PAY-08`).
6. **Unbounded `/api/tts` Disk Cache & Seeded Default Activity (`DB-07`, P1):** `server.ts:1008-1059` writes `cache/tts/<sha256>.mp3` files with no `text` length cap or disk eviction, while `getDefaultProfile()` (`src/utils/securityStorage.ts:51-91`) seeds synthetic `"Fuji Scholar"` activity (`currentStreak: 7`, `totalXp: 1180`, 7 days of fabricated history) and local-only 14-day trial state (`PAY-11`).
7. **In-Memory Intelligence Singleton Race, Missing Relational Tables & Content Deficit (`DB-08`, P2 / `PAY-12`, `EXAM-07`, `QB-04`):** `IntelligenceStore` caches all 31 entities in process memory + `data/intelligence-store.json` and flushes asynchronously via debounced non-transactional D1 HTTP batches (`DB-08`). Furthermore, D1/Supabase lack financial (`payment_orders`, `payment_transactions`, `user_subscriptions`, `payment_webhook_events`, `payment_refunds` — `PAY-12`) and `exam_attempts` / `srs_cards_user_state` (`EXAM-07`) tables, and `data/intelligence-store.json` holds only **5 questions** (`1 approved`), **0 items** across all 5 content libraries, and **0 `exam_template_questions`** (`QB-04`).

---

## 2. Storage Inventory Matrix

### 2.1 Client Browser `localStorage` Keys (15 Keys Verified)

| `localStorage` Key | Encoding / Format | Source File & Line(s) | Cloud Synced? | Data Domain & Sensitivity |
|---|---|---|---|---|
| `fuji_encrypted_profile` | 5-bit XOR (`& 0x1f`) + Base64 (plaintext JSON fallback) | `src/utils/securityStorage.ts:4, 133-174` | Yes (via `/api/cloud/sync`, unauthenticated) | Student profile, `email`, `googleSub`, `isSubscribed`, `subscriptionPlan`, `subscriptionExpiryDate`, `trialStartDate`, `studyHistory` (**High — Entitlement/PII**) |
| `fuji_encrypted_srs_cards` | 5-bit XOR (`& 0x1f`) + Base64 (plaintext JSON fallback) | `src/utils/securityStorage.ts:5, 176-193` | Yes (via `/api/cloud/sync`) | Per-user SRS deck state, intervals, ease factors, `exampleJp`/`exampleFurigana` (XSS sink if poisoned) (**Medium**) |
| `fuji_encrypted_exam_results` | 5-bit XOR (`& 0x1f`) + Base64 (plaintext JSON fallback) | `src/utils/securityStorage.ts:6, 195-212` | Yes (via `/api/cloud/sync`) | Completed mock exam scores, pass/fail status, timestamps (**Medium**) |
| `fuji_custom_exams_v1` | 5-bit XOR (`& 0x1f`) + Base64 (plaintext JSON fallback) | `src/utils/securityStorage.ts:430-449` | Yes (via `/api/cloud/sync`) | Custom/AI-generated mock exams including answer keys (**Medium**) |
| `fuji_mistake_notebook_v1` | Plaintext JSON | `src/utils/securityStorage.ts:239-256` | Yes (via `/api/cloud/sync`) | Missed MCQ records, SRS review dates, explanations (**Low-Medium**) |
| `fuji_study_plan_v1` | Plaintext JSON | `src/utils/securityStorage.ts:409-427` | Yes (via `/api/cloud/sync`) | Student weekly revision tasks & schedule (**Low**) |
| `fuji_question_bank_v1` | Plaintext JSON | `src/utils/securityStorage.ts:215-236` | **No (Local-only)** | Admin/Teacher edited question bank items + answer keys (**High — Operational/IP**) |
| `fuji_user_role_v1` | Plaintext String (`student`/`teacher`/`admin`) | `src/utils/securityStorage.ts:320-335`; `src/App.tsx:342-344, 621` | **No (Local-only)** | Legacy client role state (dead read in `App.tsx`, still written) (**High — Auth artifact**) |
| `fuji_batches_v1` | Plaintext JSON | `src/utils/securityStorage.ts:338-356` | **No (Local-only)** | Cohort/batch rosters, teacher assignments, exam dates (**High — Operational**) |
| `fuji_alerts_v1` | Plaintext JSON | `src/utils/securityStorage.ts:359-377` | **No (Local-only)** | Teacher student-intervention alerts & resolution status (**Medium — Operational**) |
| `fuji_audit_logs_v1` | Plaintext JSON (capped at 100 entries) | `src/utils/securityStorage.ts:380-406` | **No (Local-only)** | Portal admin/teacher audit trail (**High — Security/Audit**) |
| `fuji_admissions_crm_leads` | Plaintext JSON | `src/components/AdminPortalView.tsx:64, 155-179` | **No (Local-only)** | Admissions CRM leads: student `name`, `whatsapp` phone, `cityState`, `course`, `stage` (**Critical — Student PII**) |
| `fuji_admin_recycle_bin` | Plaintext JSON | `src/components/AdminPortalView.tsx:92, 118-137` | **No (Local-only)** | Soft-deleted questions, batches, and CRM leads (contains PII) (**High — PII/Recovery**) |
| `fuji_kana_completed_v1` | Plaintext JSON | `src/components/KanaWritingStudio.tsx:199-207` | **No (Local-only)** | Kana Writing Studio character completion progress (**Low-Medium — User Progress**) |
| `fuji_preferred_currency` | Plaintext String (`INR`/`AED`/`USD`/`EUR`/`GBP`) | `src/utils/currency.ts:50-77` | **No (Local-only)** | UI currency preference (harmless UI preference) (**Low**) |

> **Note:** `src/components/MockExamView.tsx` holds in-progress exam answers (`mcqAnswers`, `openEndedAnswers`), timer (`timeRemainingSeconds`), and audio replay state (`playedListeningIds`) only in ephemeral React `useState`—not even in `localStorage` or any database (`EXAM-07`).

---

### 2.2 Cloudflare Bindings, D1 Tables & Workers KV Keys

Configured in `wrangler.toml:5-12`:
- **D1 Binding:** `DB` (`database_name = "fuji-academy-db"`, `database_id = "[REDACTED]"`)
- **KV Binding:** `KV` (`id = "[REDACTED]"`)
- **REST Access (`server/db/cloudflareClient.ts`):** Express server accesses the same D1 & KV via `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_D1_DATABASE_ID`, `CLOUDFLARE_KV_NAMESPACE_ID`, and `CLOUDFLARE_API_TOKEN` (all values `[REDACTED]`).

#### Cloudflare Workers KV Keys
| KV Key Pattern | Writer(s) | Reader(s) | Contents |
|---|---|---|---|
| `fuji_user_<userId>` | `server.ts:1438-1451`, `functions/api/[[path]].ts:220-223`, `netlify/functions/api.ts:233-247` | `server.ts:1384-1398`, `functions/api/[[path]].ts:164-174`, `netlify/functions/api.ts:185-195` | Full client `CloudSyncPayload` JSON blob (`profile`, `cards`, `results`, `mistakes`, `studyPlan`, `customExams`, `updatedAt`) |
| `fuji_intelligence_state_v1` | `server/db/intelligenceStore.ts:106, 690, 762, 2753+` | `intelligenceStore.ts:688, 705, 742`, `functions/api/[[path]].ts:246` | Entire 31-entity `IntelligenceDatabaseState` JSON snapshot served read-only by CF Pages Edge `/api/intelligence/*` GET routes |

#### Cloudflare D1 Tables (`cloudflare/d1_intelligence_migration.sql` + Implicit Runtime Tables)
| Table / Group | Defined in Repo SQL? | Queried By | Audit Status |
|---|---|---|---|
| `users` (`google_sub`, `email`, `name`, `avatar_url`, `updated_at`) | **NO (Missing DDL)** | `server.ts:1326`, `functions/api/[[path]].ts:119`, `netlify/functions/api.ts:140` | **P0 Missing Schema (`DB-03`)**; errors silently swallowed via `.catch(() => {})`; lacks `role`, `id`, `subscription_*`, `trial_starts_at` |
| `user_progress` (`user_id`, `payload_json`, `updated_at`) | **NO (Missing DDL)** | `server.ts:1374, 1427`, `functions/api/[[path]].ts:150, 209`, `netlify/functions/api.ts:171, 223` | **P0 Missing Schema (`DB-03`)**; single monolithic JSON blob; no version/ETag column |
| **31 Intelligence Tables** (`research_sources`, `source_permissions`, `research_jobs`, `research_documents`, `research_document_versions`, `extracted_content`, `research_findings`, `jlpt_topic_intelligence`, `jlpt_question_blueprints`, `question_bank`, `question_versions`, `question_validations`, `question_review_queue`, `vocabulary_library`, `grammar_library`, `kanji_library`, `reading_library`, `listening_library`, `learning_content_versions`, `exam_templates`, `exam_template_questions`, `competitor_profiles`, `competitor_observations`, `competitor_reports`, `teacher_approvals`, `publishing_events`, `membership_entitlements`, `student_learning_progress`, `ai_usage_logs`, `research_audit_logs`, `scheduler_config`) | Yes (`cloudflare/d1_intelligence_migration.sql:11-526`) | `server/db/intelligenceStore.ts` (`ensureD1Schema`, `hydrateFromD1`, `syncAllToCloud`) | Present in D1 migration; hydrated into Express memory on startup; batch-flushed via non-transactional HTTP chunking (`cloudflareClient.ts:108-146`) |
| Financial & Payment Tables (`payment_orders`, `payment_transactions`, `user_subscriptions`, `payment_webhook_events`, `payment_refunds`) | **NO** | None | **P0/P1 Missing (`PAY-06` / `PAY-07` / `PAY-11` / `PAY-12`)** |
| Exam & Learning Relational Tables (`exam_attempts`, `srs_cards_user_state`, `batches`, `crm_leads`, `intervention_alerts`, `sessions`) | **NO** | None | **P0/P1 Missing (`DB-02` / `EXAM-07`)** |

---

### 2.3 Supabase PostgreSQL Schema & RLS Inventory (`supabase/migrations/001_fuji_intelligence_engine.sql`)

| # | Table Name | RLS Enabled (`ENABLE ROW LEVEL SECURITY`)? | RLS Policy Defined? | Written/Read by `intelligenceStore.ts`? | Audit Finding |
|---|---|---|---|---|---|
| 1 | `public.research_sources` | **Yes** (`line 552`) | **No policy** (blocks `anon`/`authenticated`; bypassed by service role) | No | Unused at runtime (`DB-05`) |
| 2 | `public.source_permissions` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 3 | `public.research_jobs` | **Yes** (`line 553`) | **No policy** | No | Unused at runtime (`DB-05`) |
| 4 | `public.research_documents` | **Yes** (`line 554`) | **No policy** | No | Unused at runtime (`DB-05`) |
| 5 | `public.research_document_versions` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 6 | `public.extracted_content` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 7 | `public.research_findings` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 8 | `public.jlpt_topic_intelligence` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 9 | `public.jlpt_question_blueprints` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 10 | `public.question_bank` | **Yes** (`line 551`) | `qb_student_read_approved` (`FOR SELECT USING (approval_status = 'approved')`) | No | **Policy leaks `pro`/`premium` questions & `correct_index` (`DB-04`, `QB-01`)** |
| 11 | `public.question_versions` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 12 | `public.question_validations` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 13 | `public.question_review_queue` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 14 | `public.vocabulary_library` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 15 | `public.grammar_library` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 16 | `public.kanji_library` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 17 | `public.reading_library` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 18 | `public.listening_library` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 19 | `public.learning_content_versions` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 20 | `public.exam_templates` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 21 | `public.exam_template_questions` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 22 | `public.competitor_profiles` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 23 | `public.competitor_observations` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 24 | `public.competitor_reports` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 25 | `public.teacher_approvals` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 26 | `public.publishing_events` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 27 | `public.membership_entitlements` | **NO** | No | No | **RLS Disabled (`DB-04`)** |
| 28 | `public.student_learning_progress` | **NO** | No | No | **RLS Disabled — exposes student weakness data (`DB-04`)** |
| 29 | `public.ai_usage_logs` | **NO** | No | **Insert only** (`intelligenceStore.ts:2956-2975`, errors ignored) | **RLS Disabled (`DB-04`); write-only mirror (`DB-05`)** |
| 30 | `public.research_audit_logs` | **Yes** (`line 555`) | **No policy** | **Insert only** (`intelligenceStore.ts:3014-3032`, errors ignored) | Write-only audit mirror; never read back (`DB-05`) |

*Summary:* **5/30** tables have RLS enabled (`question_bank`, `research_sources`, `research_jobs`, `research_documents`, `research_audit_logs`). **25/30** tables have **NO RLS enabled**. Note also that `scheduler_config` (entity 31 in D1) and `users` / `user_progress` (designed in `FUJI_RESEARCH_DATABASE.md:23-36`) are completely absent from `001_fuji_intelligence_engine.sql`.

---

### 2.4 `data/intelligence-store.json` Current State Inventory

Verified directly by inspecting `data/intelligence-store.json` (2,527 lines):

| Entity Array / Map | Count | Readiness / Audit Observation |
|---|---:|---|
| `research_sources` | 5 | Permitted seed sources (`jlpt.jp`, `jpf.go.jp`, `edrdg.org`, `tatoeba.org`, `nat-test.com`) |
| `source_permissions` | 5 | Seeded permission records matching the 5 sources |
| `research_jobs` | 28 | Mostly `acceptance-test` / `acceptance-test-dup` runs; includes 1 stuck job `94d72926-...` (`status: "running"`, `startedAt: "2026-11-26T07:50:54.504Z"`) |
| `research_documents` | 5 | 5 ingested HTML snapshots from Nov 25, 2026 |
| `research_document_versions` | 1 | Minimal version history |
| `extracted_content` | **0** | Empty — no extracted vocab/kanji/grammar records |
| `research_findings` | 31 | Mostly test run outputs |
| `jlpt_topic_intelligence` | 4 | Seed topic metrics |
| `jlpt_question_blueprints` | 6 | Seed blueprints |
| `question_bank` | **5** | **Only 1 `approved`** (`FJ-N4-MWYIMZQS-645`, `tier: pro`), **1 `pending_review`** (`FJ-N4-MWYIMZQS-430`), **3 `rejected`** (`FJ-N5-*`, `FJ-N4-*`). **0 items** for N3/N2/N1/NAT-TEST |
| `question_versions` | 1 | Single version record |
| `question_validations` | 6 | Validation runs |
| `question_review_queue` | 2 | Review queue items |
| `vocabulary_library` | **0** | **Empty** |
| `grammar_library` | **0** | **Empty** |
| `kanji_library` | **0** | **Empty** |
| `reading_library` | **0** | **Empty** |
| `listening_library` | **0** | **Empty** |
| `learning_content_versions` | **0** | **Empty** |
| `exam_templates` | 5 | Seeded template shells |
| `exam_template_questions` | **0** | **Empty** — no questions linked to dynamic templates |
| `competitor_profiles` | 4 | Seeded profiles |
| `competitor_observations` | **0** | Empty |
| `competitor_reports` | **0** | Empty |
| `teacher_approvals` | 1 | 1 approval record |
| `publishing_events` | 1 | 1 publish event |
| `membership_entitlements` | 3 keys | `free`, `pro`, `premium` |
| `student_learning_progress` | 1 | Test record |
| `ai_usage_logs` | **0** | Empty — `/api/ai/*` routes bypass `aiClient.ts` |
| `research_audit_logs` | 41 | Seed + acceptance test audit entries |
| `scheduler_config` | 11 keys | Config object (`monthlyBudgetUsd: 25.0`, `targetExamDate: "2026-12-06"`) |

---

## 3. Deep-Dive Technical Findings

### 3.1 `securityStorage.ts`: 5-Bit XOR Obfuscation, Plaintext Fallback, Seed Contamination & Trial Reset (`DB-01`, `DB-07`, `PAY-11`)
- **5-bit XOR cipher (`src/utils/securityStorage.ts:3-25`, `DB-01`):** `secureEncrypt()` encodes JSON using `charCode ^ (saltCode & 0x1f)` against the hardcoded browser bundle string `ENCRYPTION_SALT = 'FUJI_ACADEMY_SECURE_VAULT_2026'`, then Base64-encodes via `btoa(unescape(encodeURIComponent(...)))`. Because `& 0x1f` masks each salt character down to 5 bits (`0..31`), it is trivial reversible obfuscation that offers zero confidentiality or tamper resistance.
- **Plaintext JSON bypass (`lines 31-33`, `DB-01`):** `secureDecrypt()` checks `if (encryptedString.startsWith('{') || encryptedString.startsWith('[')) return JSON.parse(encryptedString);`. Any user can paste raw JSON (`{"isSubscribed":true,"subscriptionPlan":"lifetime"}`) directly into `localStorage.fuji_encrypted_profile` via DevTools without even running the XOR cipher.
- **Seeded `"Fuji Scholar"` profile (`lines 51-91, 151-170`, `DB-07`):** `getDefaultProfile()` generates a synthetic profile (`name: 'Fuji Scholar'`, `email: 'scholar@fujiacademy.jp'`, `currentStreak: 7`, `totalXp: 1180`, 7 days of `initialHistory`). In `loadProfile()` (`lines 152-160`), if a real learner has `<= 1` history entries, the app silently merges the fake 7-day seed history into their real progress.
- **Local-only trial reset (`lines 85-87, 113-127`, `PAY-11`):** `trialStartDate: now.toISOString()` and `trialDurationDays: 14` are initialized locally in the browser; clearing site storage or opening an incognito window grants an infinite 14-day free trial.

### 3.2 Unpersisted Data Silos Across Client Operations (`DB-02`, `SEC-12`)
While `App.tsx:375-395` debounces cloud sync for 6 student state arrays (`profile`, `cards`, `results`, `mistakes`, `studyPlan`, `customExams`), **nine operational and learning domains remain trapped in device-local `localStorage`**:
1. **Admissions CRM Leads (`AdminPortalView.tsx:64, 155-179`):** Stores real prospective student names, WhatsApp numbers, cities, and enrollment stages in plaintext `fuji_admissions_crm_leads`. Switching browsers or clearing cache permanently deletes leads, and storing unencrypted PII in `localStorage` violates privacy best practices.
2. **Admin Recycle Bin (`AdminPortalView.tsx:92, 118-137`):** Soft-deleted questions, batches, and CRM leads exist only on the deleting admin's browser.
3. **Batches (`securityStorage.ts:338-356`), Intervention Alerts (`lines 359-377`), Audit Logs (`lines 380-406`), Question Bank Edits (`lines 215-236`):** Teacher and Admin changes made in `TeacherPortalView` / `AdminPortalView` never persist to D1 or Supabase and are invisible to other staff members.
4. **Kana Writing Completion (`KanaWritingStudio.tsx:199-207`):** `fuji_kana_completed_v1` is not included in `CloudSyncPayload` (`cloudSync.ts:17-25`), so Google sign-in users lose all Kana Writing Studio progress across devices.
5. **User Role (`securityStorage.ts:320-335`, `App.tsx:342-344, 621`, `SEC-12`):** `saveUserRole` still writes `fuji_user_role_v1` to `localStorage`, even though `App.tsx:100-109` switched to URL/query portal resolution (`?portal=admin|teacher`).

### 3.3 Missing Core DDL (`users` and `user_progress`) (`DB-03`)
- `server.ts:1326, 1374, 1427`, `functions/api/[[path]].ts:119, 150, 209`, and `netlify/functions/api.ts:140, 171, 223` all execute SQL against `users` (`google_sub`, `email`, `name`, `avatar_url`, `updated_at`) and `user_progress` (`user_id`, `payload_json`, `updated_at`).
- `cloudflare/d1_intelligence_migration.sql:5` explicitly notes: `-- Note: Existing users and user_progress tables are left untouched.`
- A repository-wide search confirms **no `.sql` file in `cloudflare/`, `supabase/`, or anywhere else creates `users` or `user_progress`**. Any fresh D1 provisioning or local D1 emulator running `d1_intelligence_migration.sql` lacks both core tables. Furthermore, `POST /api/auth/google` swallows D1 upsert failures via `.catch(() => {})` (`functions/api/[[path]].ts:129`, `netlify/functions/api.ts:148`), masking schema failures in production.

### 3.4 Missing Financial, Subscription, Exam & SRS Schema (`PAY-06`, `PAY-07`, `PAY-12`, `EXAM-07`, `DB-02`)
Neither D1 nor Supabase contains any relational schema for:
- **Payments & Billing (`PAY-06`, `PAY-07`, `PAY-12`):** `payment_orders`, `payment_transactions`, `user_subscriptions`, `payment_webhook_events`, `payment_refunds`, `payment_audit_logs`.
- **Exam Engine (`EXAM-07`):** `exam_attempts` (server-created `started_at`, `ends_at`, frozen question snapshot, autosaved `answers_json`, `status`, `score_summary`), preventing server-side timer enforcement and cross-device/refresh recovery.
- **Per-User SRS State (`DB-02`):** `srs_cards_user_state` (currently stored inside a monolithic JSON array inside `user_progress.payload_json`).

### 3.5 Supabase RLS Gaps & Unused Split-Brain Persistence (`DB-04`, `DB-05`)
- **25 of 30 tables unprotected (`DB-04`):** `supabase/migrations/001_fuji_intelligence_engine.sql:551-555` enables RLS on only 5 tables (`question_bank`, `research_sources`, `research_jobs`, `research_documents`, `research_audit_logs`). If Supabase's PostgREST (`anon` key) is exposed on any project using this migration, all 25 remaining tables—including `student_learning_progress`, `membership_entitlements`, `teacher_approvals`, `question_review_queue`, `ai_usage_logs`, and `competitor_reports`—are readable/writable without row-level restrictions.
- **Tier & Answer-Key Leakage on `question_bank` (`DB-04`, `QB-01`):** Policy `qb_student_read_approved` (`lines 559-561`) uses `USING (approval_status = 'approved')` without checking `membership_tier` (`free` vs `pro` vs `premium`) or stripping `correct_index`/`explanation`.
- **Unused Supabase Persistence & Missing Env Config (`DB-05`):** `server/db/intelligenceStore.ts:583-593, 2956-3032` reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, neither of which is in `.env` or `.env.example`, and even when set, never reads from Supabase and only executes fire-and-forget `.insert()` calls (`.then(() => {}, () => {})`) on `ai_usage_logs` and `research_audit_logs`. The remaining 28 tables live exclusively in Express memory + `data/intelligence-store.json` + Cloudflare D1/KV.

### 3.6 Cloud Sync IDOR & Unchecked Blob Overwrite (`SEC-03`, `PAY-08`)
- **Unauthenticated IDOR (`SEC-03`, `PAY-08`):** Any anonymous caller can `GET /api/cloud/load?userId=<targetGoogleSub>` or `POST /api/cloud/sync` with `{ userId: "<targetGoogleSub>", payload: ... }` across all three runtimes (`server.ts:1360-1462`, `functions/api/[[path]].ts:138-232`, `netlify/functions/api.ts:157-258`).
- **Trusts Client Entitlements (`PAY-08`):** `POST /api/cloud/sync` persists `payload.profile.isSubscribed`, `subscriptionPlan`, `subscriptionExpiryDate`, and `trialStartDate` verbatim into D1/KV.
- **Blind Last-Write-Wins Blob Overwrite (`SEC-03`):** `user_progress` stores the entire student state (`profile`, `cards`, `results`, `mistakes`, `studyPlan`, `customExams`) as one `payload_json` column (`App.tsx:382-390`). There is no `version` / `etag` / `expectedUpdatedAt` optimistic lock, no per-entity merge, and no conflict detection: opening the app in two tabs or on mobile + desktop silently overwrites recent SRS reviews or exam results with stale state from the other device. Additionally, `d1Ok` and `kvOk` can diverge without rollback (`server.ts:1453`).

### 3.7 Runtime Parity Gap, Unbounded `/api/tts` Cache, Singleton Race & Content Readiness (`DB-06`, `DB-07`, `DB-08`, `QB-04`)
- **Serverless Runtime Parity Gap (`DB-06`):** `functions/api/[[path]].ts:241-349` reads `fuji_intelligence_state_v1` only from KV (never querying D1 intelligence tables, returning `supabaseConfigured: false`, `monthlySpend: 0`), omits all `POST`/`PATCH` Intelligence endpoints, and `netlify/functions/api.ts` omits `/api/intelligence/*` completely.
- **Unbounded `/api/tts` Disk Cache (`DB-07`):** `server.ts:1008-1059` writes `cache/tts/<sha256>.mp3` files to local disk with zero `text` length cap, zero total size limit, and zero LRU eviction.
- **In-Memory Intelligence Singleton Race & Non-Transactional D1 Flush (`DB-08`):** `IntelligenceStore` (`server/db/intelligenceStore.ts:566-2947`) holds the entire DB state as a monolithic singleton (`this.state`), writes `data/intelligence-store.json` locally, and debounces `syncAllToCloud()` across chunked HTTP POSTs (`cloudflareClient.ts:108-146`, max 20 statements / 75 KB per batch) without an outer SQL transaction, risking lost or partial writes across concurrent requests or cold starts. One `research_jobs` record (`94d72926-2c3c-4e4a-8f33-d50a9cec832d`, `2026-11-26`) also remains stuck in `status: "running"`.
- **Content Store Readiness Deficit (`QB-04`):** Only **1 approved question** (`FJ-N4-MWYIMZQS-645`, `tier: pro`) exists in `data/intelligence-store.json` (plus 1 `pending_review` and 3 `rejected`), while all 5 learning libraries (`vocabulary_library`, `grammar_library`, `kanji_library`, `reading_library`, `listening_library`) and `exam_template_questions` have **0 records**.

---

## 4. Database & Persistence Issue Register

| ID | Priority | Title | Affected File(s) & Line(s) |
|---|---|---|---|
| **DB-01** | **P0** | Reversible 5-Bit XOR Obfuscation & Plaintext JSON Fallback Claimed as Encryption | `src/utils/securityStorage.ts:3-46` |
| **DB-02** | **P0** | Authoritative User, Exam, Mistake, Study Plan & Admin Data Stored Only in Client `localStorage` | `src/utils/securityStorage.ts:51-449`, `src/App.tsx:112-125, 330-390`, `src/components/AdminPortalView.tsx:64, 92, 118-179`, `src/components/KanaWritingStudio.tsx:199-207` |
| **DB-03** | **P0** | Missing `users` and `user_progress` Table DDL in D1 Migrations Despite Active Backend Queries | `cloudflare/d1_intelligence_migration.sql:5`, `server.ts:1326, 1374, 1427`, `functions/api/[[path]].ts:119, 150, 209`, `netlify/functions/api.ts:140, 171, 223` |
| **DB-04** | **P0** | Supabase RLS Disabled on 25 of 30 Tables & Overly Permissive `question_bank` Policy | `supabase/migrations/001_fuji_intelligence_engine.sql:548-561` |
| **DB-05** | **P1** | Supabase Persistence Unused Except Two Fire-and-Forget Log Inserts; Missing Env Config | `server/db/intelligenceStore.ts:583-589, 2956-3032`, `.env`, `.env.example` |
| **DB-06** | **P1** | Production Serverless Runtime Parity Gap for Cloud Persistence & Intelligence Mutations | `functions/api/[[path]].ts:39-352`, `netlify/functions/api.ts:70-268`, `wrangler.toml`, `server.ts` |
| **DB-07** | **P1** | Unbounded `/api/tts` Disk Cache & Local-Only Seeded Default Activity | `server.ts:1008-1059`, `src/utils/securityStorage.ts:51-91` |
| **DB-08** | **P2** | In-Memory Intelligence Singleton Race & Debounced Flush Risk | `server/db/intelligenceStore.ts:566-2947`, `data/intelligence-store.json` |
| **PAY-08** *(xref)* | **P0** | Client-Side Subscription Forgery & Server Tier Spoofing (`?tier=premium`) | `src/utils/securityStorage.ts:3-46, 133-174`, `server/routes/intelligenceRoutes.ts:285-292, 328-332`, `functions/api/[[path]].ts:295-305` |
| **PAY-11** *(xref)* | **P1** | Local-Only 14-Day Trial Start & No Feature Gating When Trial Expires | `src/utils/securityStorage.ts:85-128`, `src/App.tsx:590-598`, `server.ts`, `functions/api/[[path]].ts` |
| **PAY-12** *(xref)* | **P1** | Zero Refund, Dispute, Cancellation, Financial Ledger & Reconciliation Schema | `cloudflare/d1_intelligence_migration.sql`, `supabase/migrations/001_fuji_intelligence_engine.sql`, `server.ts:860-975`, `src/components/AdminPortalView.tsx` |
| **SEC-03** *(xref)* | **P0** | Unauthenticated IDOR on `/api/cloud/load` & `/api/cloud/sync` & Blind Blob Overwrite | `server.ts:1360-1462`, `functions/api/[[path]].ts:138-232`, `netlify/functions/api.ts:157-258`, `src/components/SRSFlashcardView.tsx:411` |
| **EXAM-07** *(xref)* | **P1** | Ephemeral Exam Attempt State & Missing Server-Side `exam_attempts` Schema | `src/components/MockExamView.tsx:51-60, 98-124`, `cloudflare/d1_intelligence_migration.sql` |
| **QB-04** *(xref)* | **P2** | Content Store Readiness Deficit (`data/intelligence-store.json` 1 Approved Question, 0 Library Items) | `data/intelligence-store.json`, `src/data/srsCardsData.ts:79`, `src/data/kanaWritingData.ts:172, 187, 202` |

---

### Detailed Issue Entries

#### `DB-01` — Reversible 5-Bit XOR Obfuscation & Plaintext JSON Fallback Claimed as Encryption
- **Priority:** `P0`
- **Affected File(s) & Line(s):** `src/utils/securityStorage.ts:3-46` (`ENCRYPTION_SALT`, `secureEncrypt`, `secureDecrypt`)
- **Current Behaviour:** `secureEncrypt` XORs each UTF-8 character with `saltCode & 0x1f` (only 5 bits / `0..31`) using hardcoded `ENCRYPTION_SALT = 'FUJI_ACADEMY_SECURE_VAULT_2026'` and Base64-encodes it. `secureDecrypt` (`lines 31-33`) explicitly accepts unencrypted JSON starting with `{` or `[`.
- **Expected Behaviour:** Remove misleading "encryption" claims and client-side XOR obfuscation; store sensitive/authoritative records server-side in a database protected by TLS, auth, and managed encryption at rest, keeping only non-sensitive UI preferences in `localStorage`.
- **Business Impact:** Any user or attacker can trivially decode or forge `fuji_encrypted_profile`, `fuji_encrypted_exam_results`, `fuji_encrypted_srs_cards`, and `fuji_custom_exams_v1`.
- **Proposed Fix:** Migrate all authoritative entities to server DB tables; remove `secureEncrypt`/`secureDecrypt` for sensitive data and retain plain JSON only for harmless client cache/UI preferences (`fuji_preferred_currency`, `fuji_ui_prefs`).
- **Test Case:** Write raw JSON `{"isSubscribed":true}` to `fuji_encrypted_profile` and reload — inspect browser `localStorage` and verify server `/api/billing/status` still returns `tier: 'free'`.

---

#### `DB-02` — Authoritative User, Exam, Mistake, Study Plan & Admin Data Stored Only in Client `localStorage`
- **Priority:** `P0`
- **Affected File(s) & Line(s):** `src/utils/securityStorage.ts:51-449`, `src/App.tsx:112-125, 330-390`, `src/components/AdminPortalView.tsx:64, 92, 118-179`, `src/components/KanaWritingStudio.tsx:199-207`
- **Current Behaviour:** Fifteen `localStorage` keys hold profile, SRS cards, exam results, custom exams, mistakes, study plan, roles, question bank, batches, alerts, audit logs, CRM leads (`fuji_admissions_crm_leads`), recycle bin (`fuji_admin_recycle_bin`), kana completion (`fuji_kana_completed_v1`), and currency. Even with Google Sign-In, Admin/Teacher/CRM/Batches/Alerts/AuditLogs/QuestionBank and `fuji_kana_completed_v1` **never** sync to any server database.
- **Expected Behaviour:** Central relational database (D1/Supabase) must be the system of record for students, exams, attempts, SRS progress, Kana completion, mistakes, CRM leads, batches, alerts, audit logs, and question bank, with explicit conflict-safe local data migration on first login.
- **Business Impact:** Clearing browser cache or switching devices permanently destroys student progress and all Teacher/Admin/CRM records; multi-user collaboration between Admin, Teacher, and Student browsers is impossible; student PII (WhatsApp numbers) sits unauthenticated in browser storage.
- **Proposed Fix:** Build relational tables (`srs_cards_user_state`, `kana_user_progress`, `batches`, `crm_leads`, `intervention_alerts`, `admin_audit_logs`, `recycle_bin_items`) + authenticated CRUD APIs for student and LMS entities; implement a reversible one-time local-to-cloud migration prompt upon authentication.
- **Test Case:** (1) Sign in as Admin/Teacher across two different browsers; verify CRM leads, batches, alerts, audit logs, and question bank edits match from the central database. (2) Student completes `あ` in `KanaWritingStudio`, clears `localStorage`, and signs back in -> `あ` remains completed from server DB.

---

#### `DB-03` — Missing `users` and `user_progress` Table DDL in D1 Migrations Despite Active Backend Queries
- **Priority:** `P0`
- **Affected File(s) & Line(s):** `cloudflare/d1_intelligence_migration.sql:5`, `server.ts:1326, 1374, 1427`, `functions/api/[[path]].ts:119, 150, 209`, `netlify/functions/api.ts:140, 171, 223`
- **Current Behaviour:** `cloudflare/d1_intelligence_migration.sql:5` notes *"Existing users and user_progress tables are left untouched"*, and zero SQL files in the repo contain `CREATE TABLE users` or `CREATE TABLE user_progress`—yet all three backends run `INSERT`/`SELECT` against both tables (and `/api/auth/google` silently swallows DB failures with `.catch(() => {})`).
- **Expected Behaviour:** All tables queried by application code (`users`, `user_progress`, plus `sessions`, `payment_*`, and operational tables) must be defined in versioned, idempotent SQL migration files (`CREATE TABLE IF NOT EXISTS ...`) checked into source control, with DB errors surfaced/logged.
- **Business Impact:** Fresh D1/staging environments fail `user_progress` queries (`500` on `/api/cloud/sync`) and silently drop user registrations on `/api/auth/google`; `users` also lacks `role` and `id` columns required for server RBAC and foreign keys.
- **Proposed Fix:** Add `cloudflare/migrations/0001_core_users_and_progress.sql` (defining `users` with `id`, `role`, `google_sub`, `email`, `name`, `avatar_url`, `created_at`, `updated_at` and `user_progress` with `version`) and stop swallowing DB errors silently in `/api/auth/google`.
- **Test Case:** Apply all migrations in order to a clean local Wrangler D1 instance (`wrangler d1 execute --local`); execute `/api/auth/google` and `/api/cloud/sync` and assert `users` (`role = 'student'`) and `user_progress` rows persist with zero SQL errors.

---

#### `DB-04` — Supabase RLS Disabled on 25 of 30 Tables & Overly Permissive `question_bank` Policy
- **Priority:** `P0`
- **Affected File(s) & Line(s):** `supabase/migrations/001_fuji_intelligence_engine.sql:548-561`
- **Current Behaviour:** `ENABLE ROW LEVEL SECURITY` is enabled on only 5 of 30 tables (`question_bank`, `research_sources`, `research_jobs`, `research_documents`, `research_audit_logs`), leaving 25 tables (`student_learning_progress`, `membership_entitlements`, `teacher_approvals`, `question_review_queue`, `ai_usage_logs`, etc.) wide open if Supabase PostgREST is exposed. Furthermore, the sole policy (`qb_student_read_approved`, `L559-561`) allows reading all `approved` questions without checking `membership_tier` or hiding `correct_index`/`explanation`.
- **Expected Behaviour:** Every table in `public` must have `ENABLE ROW LEVEL SECURITY`, explicit least-privilege policies scoped to `auth.uid()` / JWT `role` / `membership_tier`, and deny-by-default for `anon`/`authenticated` where admin-only.
- **Business Impact:** Exposes student progress, AI logs, unapproved drafts, and paid `premium` questions + answer keys directly via Supabase client APIs if Supabase credentials are enabled.
- **Proposed Fix:** Add `supabase/migrations/002_rls_hardening_all_tables.sql` enabling RLS on all remaining tables and enforcing user-owned (`student_id = auth.uid()`) and tier-scoped policies (plus a safe public view/RPC omitting `correct_index`).
- **Test Case:** Query each of the 30 tables using a Supabase `anon` and `free` `authenticated` JWT; assert non-public tables return `0` rows / `403`, and `free` students cannot select `membership_tier = 'premium'` rows or `correct_index` from `question_bank`.

---

#### `DB-05` — Supabase Persistence Unused Except Two Fire-and-Forget Log Inserts; Missing Env Config
- **Priority:** `P1`
- **Affected File(s) & Line(s):** `server/db/intelligenceStore.ts:583-589, 2956-3032`, `.env`, `.env.example`
- **Current Behaviour:** `intelligenceStore.ts` initializes `@supabase/supabase-js` with `SUPABASE_SERVICE_ROLE_KEY`, never reads from Supabase, never writes 28 of 30 tables to Supabase, and only executes fire-and-forget `.insert()` calls (`.then(() => {}, () => {})`) for `ai_usage_logs` and `research_audit_logs`. Neither `SUPABASE_URL` nor `SUPABASE_SERVICE_ROLE_KEY` is documented in `.env.example` or set in `.env`.
- **Expected Behaviour:** Consolidate on a single authoritative primary database architecture (Cloudflare D1 for CF Pages edge, or full Supabase PostgreSQL) with complete CRUD persistence, explicit error logging, and accurate `.env.example` documentation.
- **Business Impact:** Architectural split-brain, misleading `FUJI_INTELLIGENCE_ARCHITECTURE.md` assumptions, and silent no-ops when Supabase keys are absent.
- **Proposed Fix:** Document Cloudflare D1 as the authoritative primary runtime store (or implement full Supabase CRUD after `002_rls_hardening_all_tables.sql`), remove silent dual-write illusions, and log persistence failures explicitly.
- **Test Case:** Trigger `ai_usage_logs` and `research_audit_logs` writes in configured mode and assert persisted rows match `intelligenceStore` state with zero silent swallowed errors.

---

#### `DB-06` — Production Serverless Runtime Parity Gap for Cloud Persistence & Intelligence Mutations
- **Priority:** `P1`
- **Affected File(s) & Line(s):** `functions/api/[[path]].ts:39-352`, `netlify/functions/api.ts:70-268`, `wrangler.toml`, `server.ts`
- **Current Behaviour:** `functions/api/[[path]].ts` reads `fuji_intelligence_state_v1` only from KV (never querying D1 intelligence tables, returning `supabaseConfigured: false`, `monthlySpend: 0`), omits all `POST`/`PATCH` Intelligence endpoints, and `netlify/functions/api.ts` omits `/api/intelligence/*` completely.
- **Expected Behaviour:** Production API routes must connect consistently to the authoritative D1/PostgreSQL store so Teacher approvals, Admin sources, and student progress reflect live database state rather than a stale/empty KV blob.
- **Business Impact:** Admin/Teacher portal mutations fail (`404`) in production on Cloudflare Pages, and `GET /api/intelligence/overview` shows zero/stale data if KV was never populated by Express.
- **Proposed Fix:** Implement D1-backed Intelligence endpoints in `functions/api/[[path]].ts` (or deploy the unified backend behind a single `/api/*` origin) and eliminate split KV-blob vs. D1-table divergence.
- **Test Case:** Approve a question in Teacher Portal on the deployed Cloudflare Pages runtime and reload Student `entitled-questions`; assert the newly approved question appears immediately from D1.

---

#### `DB-07` — Unbounded `/api/tts` Disk Cache & Local-Only Seeded Default Activity
- **Priority:** `P1`
- **Affected File(s) & Line(s):** `server.ts:1008-1059` (`/api/tts`), `src/utils/securityStorage.ts:51-91` (`getDefaultProfile`)
- **Current Behaviour:** `server.ts:1008-1059` writes `cache/tts/<sha256>.mp3` files to local disk with no `text` length limit, no total cache size cap, and no eviction. Meanwhile, `getDefaultProfile()` (`src/utils/securityStorage.ts:51-91`) seeds fake 7-day study activity (`name: 'Fuji Scholar'`, `currentStreak: 7`, `totalXp: 1180`, 7 days of `initialHistory`) into new profiles, and `loadProfile()` (`lines 152-160`) merges that fake history into real learners with `<= 1` history entry.
- **Expected Behaviour:** Bound TTS input length (`<= 500` chars), enforce an LRU/size cap on `cache/tts/` (e.g., `100 MB` or store in R2/object storage), and initialize real authenticated accounts with clean zeroed study history (`currentStreak: 0`, `totalXp: 0`, `[]`), gating `"Fuji Scholar"` behind an explicit Demo Mode.
- **Business Impact:** Disk exhaustion DoS via repeated unique `/api/tts` requests; fabricated learner XP/streaks indistinguishable from real student activity.
- **Proposed Fix:** Add `maxLength = 500` validation and LRU cache pruning in `server.ts`, and remove fake seeded 7-day study history from `getDefaultProfile()` for authenticated accounts.
- **Test Case:** Sign in as a fresh student profile -> assert `studyHistory` is empty (`totalXp: 0`, `currentStreak: 0`). Send a 10,000-char `/api/tts` request -> assert HTTP `400`.

---

#### `DB-08` — In-Memory Intelligence Singleton Race & Debounced Flush Risk
- **Priority:** `P2`
- **Affected File(s) & Line(s):** `server/db/intelligenceStore.ts:566-2947`, `data/intelligence-store.json`
- **Current Behaviour:** `IntelligenceStore` caches the entire DB state as one monolithic JSON singleton in memory (`this.state`), writes `data/intelligence-store.json` locally, flushes dirty state asynchronously via a debounced timer to D1/KV (`fuji_intelligence_state_v1`), and chunks D1 writes across separate HTTP POSTs (`cloudflareClient.ts:108-146`) without an outer transaction. One `research_jobs` record (`94d72926-2c3c-4e4a-8f33-d50a9cec832d`, `2026-11-26`) also remains stuck in `status: "running"`.
- **Expected Behaviour:** Serverless or scaled Node instances must execute atomic row-level SQL queries/transactions directly against D1 or PostgreSQL rather than overwriting a single monolithic JSON snapshot, and stale `running` jobs older than 15 minutes must auto-recover.
- **Business Impact:** Concurrent requests across two instances or cold starts/process terminations before debounce flush cause lost writes and partial/overwritten state.
- **Proposed Fix:** Refactor `IntelligenceStore` methods to perform direct parameterized SQL `INSERT`/`UPDATE`/`SELECT` transactions against D1/Supabase without relying on a monolithic in-memory JSON blob, and add startup stale-job recovery.
- **Test Case:** Run two concurrent `processTeacherReviewAction` mutations on different questions; assert both updates persist cleanly in SQL without overwriting each other.

---

#### Cross-Referenced Register Entries (Required Mapping)
- **`PAY-08` (P0) — Client-Side Subscription Forgery & Server Tier Spoofing:** See `DB-01`, `SEC-03`, and `FUJI_PAYMENT_AUDIT.md`. `GET /api/intelligence/student/entitled-questions?tier=premium` (`intelligenceRoutes.ts:285-292`, `functions/api/[[path]].ts:295-305`) trusts the URL `tier` query parameter with zero session/DB verification, and `/api/cloud/sync` persists client `isSubscribed` verbatim. **Fix:** Derive `tier` solely from the authenticated user's active DB `user_subscriptions` row and strip client entitlement fields on sync. **Test Case:** Unauthenticated or `free`-tier user requesting `?tier=premium` receives only `free` templates (`401`/`free`-filtered).
- **`PAY-11` (P1) — Local-Only 14-Day Trial Start & No Feature Gating When Trial Expires:** `getDefaultProfile()` (`securityStorage.ts:85-87`) generates `trialStartDate` locally (infinitely resettable by clearing `localStorage`), and expired trials never lock Pro features in UI or server APIs. **Fix:** Anchor `trial_started_at` and `trial_ends_at` in server `user_subscriptions` on user creation and enforce `requireEntitlement` server-side + UI paywall. **Test Case:** Clear `localStorage` and sign back in with an account created 15 days ago -> server `/api/billing/status` returns `trialExpired: true, tier: 'free'`.
- **`PAY-12` (P1) — Zero Refund, Dispute, Cancellation & Financial Ledger Schema:** Neither D1 nor Supabase contains `payment_orders`, `payment_transactions`, `user_subscriptions`, `payment_webhook_events`, or `payment_refunds` tables, nor refund/revocation/reconciliation flows. **Fix:** Implement `0002_payments_and_subscriptions.sql` (PK/FK/`UNIQUE` on `cf_payment_id` and `idempotency_key`) + Cashfree refund API, reconciliation & webhook handlers. **Test Case:** Duplicate `cf_payment_id` insert is rejected by `UNIQUE` constraint; `REFUND_STATUS_WEBHOOK` (`SUCCESS`) inserts into `payment_refunds` and sets `user_subscriptions.status = 'refunded'`, `tier = 'free'`.
- **`SEC-03` (P0) — Unauthenticated IDOR on `/api/cloud/load` & `/api/cloud/sync` & Blind Blob Overwrite:** Unauthenticated read/write of any `userId` in D1/KV (`server.ts:1360-1462`, `functions/api/[[path]].ts:138-232`, `netlify/functions/api.ts:157-258`) enables account data theft, subscription tampering, Stored XSS via `SRSFlashcardView.tsx:411`, and blind last-write-wins overwrites (`App.tsx:375-395`). **Fix:** Derive `userId` strictly from verified `HttpOnly` session cookie + add `version` optimistic locking (`409 Conflict` on mismatch) + Zod schema validation + DOMPurify sanitization. **Test Case:** Cross-user `GET /api/cloud/load?userId=other` returns `401`/`403`; concurrent `POST /api/cloud/sync` with stale `expectedVersion` returns `409 Conflict`.
- **`EXAM-07` (P1) — Ephemeral Exam Attempt State & Missing Server-Side `exam_attempts` Schema:** `MockExamView.tsx:51-60` stores active answers, timer, and audio replay state only in React `useState` (lost on refresh) with no D1 `exam_attempts` table (`started_at`, `ends_at`, frozen question snapshot, `answers_json`, `tab_switch_count`). **Fix:** Add `0003_exams_srs_and_operations.sql` (`exam_attempts`) and persist/grade attempts server-side. **Test Case:** Start timed exam, answer Q1, reload browser -> `GET /api/exams/attempts/:id` restores Q1 and server `ends_at` countdown.
- **`QB-04` (P2) — Content Store Readiness Deficit & Broken `n5-04` Ruby / Katakana Transliterations:** `data/intelligence-store.json` holds only `5` questions (`1` approved, `1` pending_review, `3` rejected; `0` items for N3/N2/N1/NAT-TEST), `0` items across all 5 content libraries (`vocabulary`, `grammar`, `kanji`, `reading`, `listening`), and `0` `exam_template_questions`; additionally `srsCardsData.ts:79` has broken `<ruby>` markup and `kanaWritingData.ts` uses unnatural Katakana transliterations. **Fix:** Fix `n5-04` ruby & Katakana loanwords and populate teacher-approved items across N5–N1 libraries. **Test Case:** Verify `data/intelligence-store.json` / D1 libraries have teacher-approved items and `n5-04` renders `<ruby>明日<rt>あした</rt></ruby>`.
