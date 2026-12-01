# Fuji Japanese Academy — Phased Remediation & Implementation Plan

> **IMPORTANT APPROVAL GATE:**  
> **NO code changes have been made yet.** This document is a read-only engineering remediation plan awaiting owner/user review and explicit approval before any source code, database migration, configuration, or deployment modifications begin.

**Target Repository:** `c:\Users\CSC\Downloads\fuji-japanese-academy` (branch `main`, commit `3e991f0`)  
**Production Host:** Cloudflare Pages (`https://fuji-academy-app.pages.dev/`, `wrangler.toml`)  
**Baseline Audits Referenced:** `FUJI_UPDATED_AUDIT.md`, `FUJI_PAYMENT_AUDIT.md`, `FUJI_SECURITY_AUDIT.md`, `FUJI_DATABASE_AUDIT.md`, `FUJI_BUG_REGISTER.md`

---

## 1. Canonical Bug ID Scope & Dependency Architecture

This plan resolves **all 60 canonical Bug IDs** identified across the audit workstreams:
- **Payments (`PAY-01` – `PAY-14`):** 14 defects
- **Security & Auth (`SEC-01` – `SEC-12`):** 12 defects
- **Database & Persistence (`DB-01` – `DB-08`):** 8 defects
- **Exam Engine & Scoring (`EXAM-01` – `EXAM-12`):** 12 defects
- **Question Bank & SRS (`QB-01` – `QB-04`):** 4 defects
- **AI & Serverless Parity (`AI-01` – `AI-03`):** 3 defects
- **UI/UX, Writing, Audio & PWA (`UI-01` – `UI-07`):** 7 defects

### Dependency Order
```
Phase 0 (Emergency P0 Stop-Bleed)
   └──► Phase 1 (Auth, Sessions, RBAC, D1/Supabase Schema & Security Hardening)
           ├──► Phase 2 (Real Cashfree PG v3, Webhooks, Subscriptions & Refunds)
           └──► Phase 3 (Exam Engine, JLPT/NAT Scoring, Question Bank & AI Parity)
                   └──► Phase 4 (Writing Mode UI, SRS Audio, PWA, Cleanups & Test Suite)
```

---

## 2. Phase 0 — Immediate Emergency Containment (P0 Stop-Bleed)

**Goal:** Eliminate active revenue leakage, unauthenticated admin/teacher access, and unauthenticated data/AI abuse within hours, before full Phase 1–4 rebuilds land.

**Canonical IDs Addressed:** `PAY-01`, `PAY-03`, `PAY-04`, `PAY-06`, `PAY-08`, `SEC-01`, `SEC-02`, `SEC-03`, `SEC-05`, `SEC-09`, `SEC-12`

### Exact Target Files
- `src/components/CashfreeModal.tsx`
- `src/App.tsx`
- `src/components/Navbar.tsx`
- `server.ts`
- `server/routes/intelligenceRoutes.ts`
- `functions/api/[[path]].ts`
- `netlify/functions/api.ts`

### Changes & API Contracts
1. **Disable Client Payment Bypass (`PAY-01`, `PAY-06`):**
   - In `src/components/CashfreeModal.tsx`, remove `onUpdateSubscription(...)` from the `catch` block (`lines 107-113`), remove unconditional success inside `setTimeout` (`lines 92-106`), and remove `onUpdateSubscription` from `handleCustomLinkRedirect` (`lines 116-120`). Temporarily render `"Checkout temporarily disabled pending gateway activation"` when `/api/cashfree/*` returns `404`/`503`.
2. **Fail-Closed Payment Verification (`PAY-03`, `PAY-04`):**
   - In `server.ts:860-975`, require `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY` when `CASHFREE_ENV === 'production'` (return `503 Service Unavailable` if unset); reject missing/empty `orderId` on `POST /api/cashfree/verify` with `400 Bad Request`; delete the unconditional `{ verified: true }` fallback block.
3. **Remove Unauthenticated Portal Switching & Dead Role State (`SEC-01`, `SEC-12`):**
   - In `src/App.tsx:100-109`, replace `getInitialRoleFromUrl()` with default `'student'` until `GET /api/auth/me` confirms an authenticated `'teacher'` or `'admin'` role. Remove `saveUserRole` writes (`App.tsx:342-344, 621`) and unused `roleMenuOpen` state (`Navbar.tsx:64`).
4. **Immediate API Lockdown (`SEC-02`, `SEC-03`, `SEC-05`, `SEC-09`, `SEC-12`, `PAY-08`):**
   - Add a temporary pre-session fail-closed gate on `POST/PATCH /api/intelligence/*`, `GET /api/intelligence/review-queue`, `GET /api/intelligence/question-bank/all`, `GET /api/intelligence/usage-and-logs` (`SEC-02`), `/api/cloud/load` & `/api/cloud/sync` (`SEC-03`), and `/api/ai/*` & `/api/tts` (`SEC-09`) unless authenticated via valid bearer/session token or `ADMIN_API_SECRET` (until Phase 1 session cookies replace it).
   - Fix `intelligenceRoutes.ts:159-163` so `RESEARCH_CRON_SECRET` is enforced regardless of `triggeredBy` (fail closed if `RESEARCH_CRON_SECRET` is unset unless authenticated Admin), reject unauthenticated `PATCH /entitlements/:tier` (`SEC-05`), and disable `?tier=premium` query-param override on `/api/intelligence/student/entitled-questions` (`intelligenceRoutes.ts:285`, `functions/api/[[path]].ts:295`) — defaulting to `'free'` until Phase 1 session/DB lookup is live (`PAY-08`). Also reject client-supplied `teacherEmail` overrides in review actions (`SEC-12`).

### Phase 0 Exit Gate
- `POST /api/cashfree/verify` with `{ paymentStatus: "SUCCESS" }` returns `400`/`401`/`503`, never `200 { verified: true }`.
- Navigating to `/?portal=admin` or `/?portal=teacher` renders Student view / Login gate, never Admin or Teacher portals.
- Unauthenticated `GET /api/cloud/load?userId=123` returns `401`.

---

## 3. Phase 1 — Authentication, Session, RBAC & Database Foundation

**Goal:** Establish real server-side identity, `HttpOnly` signed sessions, RBAC, relational D1/Supabase schemas, RLS hardening, and secure client/cloud sync.

**Canonical IDs Addressed:** `DB-01`, `DB-02`, `DB-03`, `DB-04`, `DB-05`, `DB-06`, `DB-07`, `DB-08`, `SEC-01`, `SEC-02`, `SEC-03`, `SEC-04`, `SEC-05`, `SEC-06`, `SEC-07`, `SEC-08`, `SEC-09`, `SEC-11`, `SEC-12`, `PAY-08`, `PAY-11`, `PAY-12`, `EXAM-07`

### Exact Target Files
- **New D1 Migrations:**
  - `cloudflare/migrations/0001_core_users_and_progress.sql`
  - `cloudflare/migrations/0002_payments_and_subscriptions.sql`
  - `cloudflare/migrations/0003_exams_srs_and_operations.sql`
- **New Supabase Hardening Migration:**
  - `supabase/migrations/002_rls_hardening_all_tables.sql`
- **New Shared Edge/Node Auth & Security Modules:**
  - `shared/auth/sessionToken.ts` (WebCrypto HMAC-SHA256 / Ed25519 JWT sign & verify usable in both Cloudflare Pages Workers and Node Express)
  - `shared/security/sanitize.ts` (strict URL validator & HTML/text sanitizer)
- **Modified Backend & Frontend Files:**
  - `functions/api/[[path]].ts`, `server.ts`, `netlify/functions/api.ts`
  - `server/middleware/authMiddleware.ts` (new), `server/routes/intelligenceRoutes.ts`, `server/services/securityGuard.ts`, `server/agents/agent1Discovery.ts`, `server/db/intelligenceStore.ts`
  - `src/utils/securityStorage.ts`, `src/utils/cloudSync.ts`, `src/App.tsx`, `src/components/GoogleSignInButton.tsx`, `src/components/AdminPortalView.tsx`, `src/components/TeacherPortalView.tsx`, `src/components/KanaWritingStudio.tsx`, `src/components/SRSFlashcardView.tsx`, `src/components/StudyDeckView.tsx`, `src/components/CashfreeModal.tsx`
  - `public/_headers` (new), `netlify.toml`, `index.html`, `package.json` (add `dompurify`, `@types/dompurify`, `zod`)

### 3.1 Database Schema Contracts (Cloudflare D1)

#### `cloudflare/migrations/0001_core_users_and_progress.sql`
```sql
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  avatar_url TEXT,
  role TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student', 'teacher', 'admin')),
  target_level TEXT NOT NULL DEFAULT 'N5',
  mfa_verified_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS user_progress (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  payload_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id, expires_at);
```

#### `cloudflare/migrations/0002_payments_and_subscriptions.sql`
```sql
CREATE TABLE IF NOT EXISTS payment_orders (
  order_id TEXT PRIMARY KEY,
  cf_order_id TEXT UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  plan_id TEXT NOT NULL CHECK (plan_id IN ('monthly', 'annual', 'lifetime')),
  currency TEXT NOT NULL CHECK (currency IN ('INR', 'AED', 'USD', 'EUR', 'GBP')),
  expected_amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'CREATED' CHECK (status IN ('CREATED', 'ACTIVE', 'PAID', 'FAILED', 'EXPIRED', 'CANCELLED', 'REFUNDED')),
  payment_session_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES payment_orders(order_id) ON DELETE RESTRICT,
  cf_payment_id TEXT NOT NULL UNIQUE,
  payment_status TEXT NOT NULL,
  payment_method TEXT,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  verified_via TEXT NOT NULL CHECK (verified_via IN ('verify_api', 'webhook', 'reconciliation')),
  raw_payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS user_subscriptions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT CHECK (plan_id IN ('trial', 'monthly', 'annual', 'lifetime')),
  tier TEXT NOT NULL DEFAULT 'free' CHECK (tier IN ('free', 'pro', 'premium')),
  status TEXT NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'expired', 'cancelled', 'refunded', 'disputed')),
  trial_started_at TEXT NOT NULL,
  trial_ends_at TEXT NOT NULL,
  current_period_start TEXT,
  current_period_end TEXT, -- NULL for lifetime
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0 CHECK (cancel_at_period_end IN (0, 1)),
  last_order_id TEXT REFERENCES payment_orders(order_id),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS payment_webhook_events (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT NOT NULL UNIQUE,
  event_type TEXT NOT NULL,
  order_id TEXT,
  signature_verified INTEGER NOT NULL CHECK (signature_verified IN (0, 1)),
  payload_hash TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  processing_status TEXT NOT NULL DEFAULT 'processed',
  processed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS payment_refunds (
  refund_id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES payment_orders(order_id) ON DELETE RESTRICT,
  cf_refund_id TEXT UNIQUE,
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'SUCCESS', 'FAILED', 'CANCELLED')),
  reason TEXT,
  initiated_by TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_orders_user ON payment_orders (user_id, status, created_at DESC);
```

#### `cloudflare/migrations/0003_exams_srs_and_operations.sql`
```sql
CREATE TABLE IF NOT EXISTS exam_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exam_id TEXT NOT NULL,
  exam_version INTEGER NOT NULL DEFAULT 1,
  track TEXT NOT NULL CHECK (track IN ('jlpt', 'nat_test')),
  jlpt_level TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('timed-exam', 'study-research', 'retest')),
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted', 'expired', 'abandoned')),
  question_snapshot_json TEXT NOT NULL,
  answers_json TEXT NOT NULL DEFAULT '{}',
  tab_switch_count INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ends_at TEXT,
  submitted_at TEXT,
  score_json TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS srs_cards_user_state (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'new',
  interval_days REAL NOT NULL DEFAULT 0,
  ease_factor REAL NOT NULL DEFAULT 2.5,
  repetitions INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  last_reviewed_at TEXT,
  PRIMARY KEY (user_id, card_id)
);

CREATE TABLE IF NOT EXISTS kana_user_progress (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kana_char TEXT NOT NULL,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (user_id, kana_char)
);

CREATE TABLE IF NOT EXISTS batches (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  jlpt_level TEXT NOT NULL,
  teacher_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  teacher_name TEXT NOT NULL,
  target_exam_date TEXT,
  student_ids_json TEXT NOT NULL DEFAULT '[]',
  is_deleted INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS crm_leads (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  whatsapp TEXT NOT NULL,
  city_state TEXT,
  course TEXT NOT NULL,
  stage TEXT NOT NULL,
  is_deleted INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS intervention_alerts (
  id TEXT PRIMARY KEY,
  batch_id TEXT REFERENCES batches(id) ON DELETE CASCADE,
  student_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS recycle_bin_items (
  uid TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('question', 'batch', 'lead')),
  label TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  deleted_by TEXT NOT NULL,
  deleted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_attempts_user ON exam_attempts (user_id, status, started_at DESC);
```

#### `supabase/migrations/002_rls_hardening_all_tables.sql` (`DB-04`, `DB-05`, `QB-01`)
- Enable `ALTER TABLE public.<tbl> ENABLE ROW LEVEL SECURITY;` on **all 25 unprotected tables** (plus `scheduler_config`) (`DB-04`).
- Replace `qb_student_read_approved` on `public.question_bank` with a `SECURITY DEFINER` view/RPC (`public.get_entitled_questions_safe()`) that filters by `membership_tier`, omits `correct_index`, `explanation`, and `listening_script`, and restricts direct `SELECT` on `question_bank` to `service_role` / verified `teacher`/`admin` (`DB-04`, `QB-01`).
- Restrict `student_learning_progress` to `auth.uid()::text = user_id` (`DB-04`).
- Consolidate primary runtime writes onto D1 (or complete Supabase CRUD + explicit error logging + `.env.example` documentation if retaining Supabase) (`DB-05`), refactor `IntelligenceStore` to atomic parameterized D1 SQL queries instead of a debounced monolithic singleton (`DB-08`), and implement D1-backed Intelligence routes on `functions/api/[[path]].ts` & `netlify/functions/api.ts` (`DB-06`).

### 3.2 Authentication, RBAC & Sync API Contracts (`SEC-01`–`SEC-05`, `SEC-12`, `DB-02`, `DB-03`)

| Endpoint | Method | Auth / Role | Contract & Behaviour |
|---|---|---|---|
| `/api/auth/google` | `POST` | Public (+ Turnstile in prod, `SEC-11`) | Validates Google ID token via `tokeninfo`, **requires** `payload.email_verified === true` and `payload.aud === env.GOOGLE_CLIENT_ID` (fail closed if unset), upserts `users` (`DB-03`) + initializes `user_subscriptions` (`trialing` for 14d if new user, `PAY-11`), creates `sessions` row, sets `HttpOnly; Secure; SameSite=Lax; Path=/` signed session cookie (`SEC-04`). |
| `/api/auth/me` | `GET` | Session Cookie (`SEC-01`, `SEC-04`) | Returns `{ authenticated, user: { id, email, name, avatarUrl, role }, subscription }`. |
| `/api/auth/logout` | `POST` | Session Cookie (`SEC-04`) | Revokes `sessions` row (`revoked_at = now`), clears cookie; client resets in-memory state and clears user-specific `localStorage` cache. |
| `/api/cloud/load` | `GET` | `requireAuth` (`SEC-03`) | Derives `userId` exclusively from verified session (`ctx.user.id`). Returns `{ version, data }`. Ignores any query `?userId=`. |
| `/api/cloud/sync` | `POST` | `requireAuth` (`SEC-03`, `PAY-08`) | Derives `userId` from session; validates body with Zod; strips `isSubscribed`, `subscriptionPlan`, `subscriptionExpiryDate`, `trialStartDate`, `role`; checks `expectedVersion === currentVersion` (returns `409 Conflict` on mismatch); updates D1 + KV. |
| `/api/admin/*` | `GET/POST/PATCH/DELETE` | `requireRole('admin')` (`SEC-02`, `DB-02`) | CRUD for `crm_leads`, `batches`, `recycle_bin_items`, `admin_audit_logs`, `users` role assignment. |
| `/api/teacher/*` | `GET/POST/PATCH` | `requireRole('teacher', 'admin')` (`SEC-02`, `SEC-12`, `DB-02`) | Scoped to teacher's assigned `batches` (`teacher_user_id = ctx.user.id`) + review queue actions (deriving `teacherEmail` from verified session, never `req.body`, `SEC-12`). |
| `/api/user/kana-progress` | `GET/PUT` | `requireAuth` (`DB-02`) | Persists `kana_user_progress` per authenticated `userId`. |

### 3.3 Security & Storage Hardening (`SEC-06`, `SEC-07`, `SEC-08`, `SEC-09`, `SEC-11`, `DB-01`, `DB-07`)
1. **XSS & Open Redirect (`SEC-06`):** Wrap `SRSFlashcardView.tsx:411` and `StudyDeckView.tsx:521` `dangerouslySetInnerHTML` with `DOMPurify.sanitize(html, { ALLOWED_TAGS: ['ruby', 'rt', 'rp', 'b', 'strong', 'em', 'span'], ALLOWED_ATTR: ['class'] })`. Validate `customLink` in `CashfreeModal.tsx:119` with `new URL(link)` requiring `protocol === 'https:'` (and drop custom pre-payment unlock).
2. **SSRF (`SEC-07`):** Update `server/services/securityGuard.ts:4-52` to block IPv6 ULA (`fc00::/7`), link-local (`fe80::/10`), IPv6-mapped IPv4 (`::ffff:*`), resolve DNS (`dns.lookup(..., { all: true })`) before fetching to reject private/loopback IPs, set `redirect: 'manual'` in `agent1Discovery.ts:89` (re-validating `Location` hops), and require `admin` RBAC on `POST /api/intelligence/sources`.
3. **Headers, CORS, Rate Limiting & TTS Cache (`SEC-08`, `SEC-09`, `SEC-11`, `DB-07`):** Add `public/_headers` (CSP restricting `script-src` to `'self'`, `https://accounts.google.com`, `https://sdk.cashfree.com`, `https://challenges.cloudflare.com`; `X-Frame-Options: DENY`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`), mirror in `netlify.toml` + Express `helmet()`, replace `*` CORS with strict `ALLOWED_ORIGINS` (`APP_URL`), add Cloudflare Rate Limiting / Express sliding-window rate limits per IP/user (`SEC-08`), require `requireAuth` + quotas on `/api/ai/*` & `/api/tts` (`SEC-09`), cap `/api/tts` `text` to `<= 500` chars + LRU disk cache cap (`100 MB`) (`DB-07`), and fail closed in production on `/api/verify-turnstile` (`SEC-11`).
4. **Remove XOR & Seed Contamination (`DB-01`, `DB-07`):** Delete `ENCRYPTION_SALT` XOR cipher and plaintext bypass (`DB-01`); rename local cache keys to `fuji_cache_*`; for authenticated users start with clean zeroed metrics (`totalXp: 0`, `currentStreak: 0`, `[]` history instead of seeded `currentStreak: 7`, `totalXp: 1180`, `DB-07`) and move `"Fuji Scholar"` demo data behind an explicit `"Explore Demo Mode"` toggle.

---

## 4. Phase 2 — Real Cashfree Payment Gateway, Webhooks, Subscriptions & Refunds

**Goal:** Implement production-grade Cashfree PG v3 checkout, server-authoritative pricing/entitlements, signed webhooks, idempotency, refunds, and accurate plan durations across Cloudflare Pages & Express.

**Canonical IDs Addressed:** `PAY-01`, `PAY-02`, `PAY-03`, `PAY-04`, `PAY-05`, `PAY-06`, `PAY-07`, `PAY-08`, `PAY-09`, `PAY-10`, `PAY-11`, `PAY-12`, `PAY-13`, `PAY-14`

### Exact Target Files
- `package.json`, `index.html`, `.env.example`
- `shared/pricingCatalog.ts` (new — single source of truth for plans, currencies, durations)
- `shared/cashfreeClient.ts` (new — Edge-compatible WebCrypto + `fetch` Cashfree PG v3 client & HMAC-SHA256 webhook verifier)
- `functions/api/[[path]].ts`, `server.ts`, `netlify/functions/api.ts`
- `src/components/CashfreeModal.tsx`, `src/components/DashboardView.tsx`, `src/App.tsx`, `src/utils/currency.ts`, `src/utils/securityStorage.ts`, `src/components/AdminPortalView.tsx`

### 4.1 Server-Authoritative Pricing & Plan Catalog (`shared/pricingCatalog.ts`)
- `monthly`: duration `30 days`, `tier: 'pro'`, `{ INR: 499, AED: 39, USD: 10, EUR: 9, GBP: 8 }`
- `annual`: duration `365 days`, `tier: 'pro'`, `{ INR: 2999, AED: 179, USD: 49, EUR: 45, GBP: 39 }`
- `lifetime`: duration `null` (permanent), `tier: 'premium'`, `{ INR: 7999, AED: 449, USD: 129, EUR: 119, GBP: 99 }`

### 4.2 Cashfree API & Webhook Contracts
1. **`POST /api/cashfree/create-order` (`requireAuth`):**
   - Body: `{ planId: 'monthly' | 'annual' | 'lifetime', currency: 'INR' | 'AED' | 'USD' | 'EUR' | 'GBP' }` (ignores any client `amount`!).
   - Fails closed (`503`) if `CASHFREE_APP_ID` or `CASHFREE_SECRET_KEY` is missing in `production`.
   - Generates `orderId = "FUJI_" + crypto.randomUUID().replace(/-/g, '').slice(0, 20)`.
   - Inserts `payment_orders` (`status: 'CREATED'`, `expected_amount`, `currency`, `user_id`, `idempotency_key`).
   - Calls Cashfree `POST /pg/orders` (`x-api-version: 2023-08-01`) with `order_meta.return_url = "${APP_URL}/?order_id={order_id}"` and `order_meta.notify_url = "${APP_URL}/api/cashfree/webhook"`.
   - Updates `payment_orders` (`cf_order_id`, `payment_session_id`, `status: 'ACTIVE'`), returns `{ orderId, paymentSessionId, mode, amount, currency }`.
2. **`POST /api/cashfree/verify` (`requireAuth`):**
   - Validates `orderId` is non-empty (`400` if missing). Looks up `payment_orders WHERE order_id = ? AND user_id = ?` (`404` if not owned by caller).
   - Calls Cashfree `GET /pg/orders/{order_id}` AND `GET /pg/orders/{order_id}/payments`.
   - Verifies `order_status === 'PAID'` AND `Math.round(Number(order_amount)) === order.expected_amount` AND `order_currency === order.currency`.
   - Inserts `payment_transactions` (`cf_payment_id` UNIQUE -> idempotent) and updates `payment_orders.status = 'PAID'` + `user_subscriptions` (`current_period_end` computed from server catalog: `+30d`, `+365d`, or `NULL` for lifetime).
3. **`POST /api/cashfree/webhook` (Public, HMAC-Signed):**
   - Reads **exact raw request body** (`await request.text()` in CF Pages; `express.raw` / `verify` hook in `server.ts`).
   - Computes `HMAC-SHA256(timestamp + rawBody, CASHFREE_SECRET_KEY)` encoded in Base64 and compares constant-time against `x-webhook-signature` (rejects with `401` if invalid or timestamp skew > 5 minutes).
   - Inserts into `payment_webhook_events` (`idempotency_key` UNIQUE -> duplicate deliveries return `200 { duplicate: true }` without re-processing).
   - Handles:
     - `PAYMENT_SUCCESS_WEBHOOK`: verifies amount/currency against `payment_orders`, activates `user_subscriptions` idempotently.
     - `PAYMENT_FAILED_WEBHOOK` / `PAYMENT_USER_DROPPED_WEBHOOK`: marks `payment_orders.status = 'FAILED'` (never activates entitlement).
     - `REFUND_STATUS_WEBHOOK` (`REFUND_SUCCESS`): inserts/updates `payment_refunds`, revokes `user_subscriptions` (`status = 'refunded'`, `tier = 'free'`, `current_period_end = now`).
     - Chargeback / dispute events: sets `user_subscriptions.status = 'disputed'`, `tier = 'free'`.
4. **`POST /api/cashfree/refund` (`requireRole('admin')`):**
   - Calls Cashfree `POST /pg/orders/{order_id}/refunds`, inserts `payment_refunds`, logs `admin_audit_logs`, and revokes `user_subscriptions`.
5. **`GET /api/billing/status` (`requireAuth`) & Pending Order Reconciliation:**
   - Resolves effective tier (`free` | `pro` | `premium`) checking `current_period_end > now` (or `null` for lifetime) and `trial_ends_at > now`.
   - Adds a scheduled/admin reconciliation endpoint `POST /api/cashfree/reconcile` (protected by `RESEARCH_CRON_SECRET` / `admin`) that polls Cashfree for `payment_orders` stuck in `CREATED`/`ACTIVE` older than 10 minutes.
6. **Frontend Cashfree JS v3 SDK, Env Hygiene & Plan Gating (`src/components/CashfreeModal.tsx`, `.env.example`):**
   - Install `@cashfreepayments/cashfree-js`; remove fake card/UPI inputs, `"256-bit TLS Encrypted"` / `"SecureVault"` claims (`PAY-09`), and custom link pre-payment upgrade; invoke `cashfree.checkout({ paymentSessionId, redirectTarget: '_modal' })`; verify `?order_id=` on return via `POST /api/cashfree/verify`; reset modal state on close/reopen (`PAY-14`).
   - Remove server reliance on `VITE_CASHFREE_APP_ID` / `VITE_CASHFREE_MODE` in `server.ts`, return safe `mode` from `/api/cashfree/create-order`, and document exact Cashfree server env vars in `.env.example` (`PAY-13`).
   - Enforce feature gating on expired trials (`PAY-11`) in both server middleware (`requireEntitlement('pro')`) and UI (`DashboardView`, `MockExamView`, `SRSFlashcardView`, `MockExamGeneratorView`). Fix `DashboardView.tsx:252-256` to render actual plan label (`Monthly Pro` / `Annual Master` / `Lifetime Scholar`) (`PAY-10`).

---

## 5. Phase 3 — Examination Engine, JLPT/NAT Scoring, Question Bank & AI Parity

**Goal:** Make all JLPT/NAT exams mathematically passable and academically accurate, prevent answer-key leaks and mid-exam cheating, persist exam attempts server-side, fix SRS SM-2 scheduling, and deploy secured AI endpoints to Cloudflare Pages.

**Canonical IDs Addressed:** `EXAM-01` – `EXAM-12`, `QB-01` – `QB-04`, `AI-01` – `AI-03`, `SEC-09`, `SEC-10`

### Exact Target Files
- `src/data/mockExamsData.ts`, `src/data/natTestExamsData.ts`, `src/data/questionBankData.ts`, `src/data/jlptReadinessData.ts`, `src/data/srsCardsData.ts`, `src/data/kanaWritingData.ts`, `data/intelligence-store.json`
- `src/components/MockExamView.tsx`, `src/components/DiagnosticReportView.tsx`, `src/components/ExamHubExtras.tsx`, `src/components/MockExamGeneratorView.tsx`, `src/components/ExamResearchDrawer.tsx`, `src/components/SRSFlashcardView.tsx`, `src/components/SpeakingAndDrillsHub.tsx`
- `src/utils/srsEngine.ts`, `src/utils/securityStorage.ts`, `src/App.tsx`
- `server.ts`, `functions/api/[[path]].ts`, `netlify/functions/api.ts`, `server/services/aiClient.ts`, `server/services/securityGuard.ts`, `server/routes/intelligenceRoutes.ts`, `server/agents/*.ts`, `server/services/competitorIntel.ts`

### Fixes
1. **Scoring Math, Cutoffs & Blueprint Integrity (`EXAM-01`, `EXAM-02`, `EXAM-04`, `EXAM-05`, `EXAM-12`, `QB-02`):**
   - Fix `natTestExamsData.ts` 5Q/3Q/1Q point sums (`sumQPts === totalPoints`) (`EXAM-01`) and add authentic `4Q` and `2Q` exam papers matching `App.tsx:822` (`QB-02`).
   - Normalize `mockExamsData.ts` N5–N1 point totals (or implement proportional 0–180 scaling clearly labeled `"Practice Score"`) (`EXAM-02`), enforce the official N5/N4 combined `38/120` Language Knowledge + Reading rule (`EXAM-04`), and fix `MockExamGeneratorView.tsx:149-155` normalization (`EXAM-12`).
   - Add Listening (`聴解`) sections to N4, N3, N2, and N1 (`EXAM-05`), and move open-ended writing prompts to `SpeakingAndDrillsHub` (Fuji Communication Skills) rather than official JLPT papers.
2. **Academic Labeling & Certificates (`EXAM-03`, `EXAM-11`):**
   - Replace `"Official JLPT/NAT-TEST Performance Evaluation"`, `"Overall Scaled Score"`, `"Official Pass/Fail Seal"`, and `"CERTIFIED"` in `MockExamView.tsx` & `DiagnosticReportView.tsx` with `"Fuji Practice Assessment Report"`, `"Practice Points & Accuracy"`, and `"Fuji Practice Readiness Estimate"` (`EXAM-03`). Never issue certificates for `study-research` or `retest` modes (`EXAM-11`).
3. **Anti-Cheat, Answer-Key Isolation & Server-Side Attempts (`QB-01`, `EXAM-06`, `EXAM-07`, `EXAM-08`, `EXAM-09`, `EXAM-10`, `EXAM-11`):**
   - Strip `correctIndex`, `explanation`, `modelAnswer`, `listeningScript`, and `researchData` from unsubmitted exam payloads (`GET /api/exams/:id` and `GET /api/intelligence/student/entitled-questions`) when in `timed-exam` mode (`QB-01`). Remove transcripts printed inside `prompt` in `natTestExamsData.ts:212,409,542`.
   - Lock `study-research` mode toggle while a `timed-exam` attempt is active (`MockExamView.tsx:453-475`) (`EXAM-06`).
   - Implement `POST /api/exams/attempts`, `PATCH /api/exams/attempts/:id/autosave`, and `POST /api/exams/attempts/:id/submit` backed by D1 `exam_attempts`: server stores `ends_at`, validates deadline, tracks `visibilitychange` tab switches, fixes `setInterval` dependency array (`MockExamView.tsx:98-111`) (`EXAM-07`), saves ephemeral generated exams (`quick_baseline_*`, `*-retest-*`) so `DiagnosticReportView` and `"Retake Exam"` work cleanly (`EXAM-10`), and records unanswered MCQs consistently in `recordMistakesFromExam` (`EXAM-11`).
   - Fix `MockExamView.tsx:792,840` (`undefined === undefined` evaluating `true` for open-ended questions) and `DiagnosticReportView.tsx:318-340` by checking `q.type === 'mcq'` explicitly (`EXAM-08`). Grade open-ended drills by `questionId` (not fragile string equality on `prompt`) and return `0` / `"Pending review"` on empty or invalid answers (`EXAM-09`).
4. **Question Bank Distribution, SRS SM-2 & Content Libraries (`QB-02`, `QB-03`, `QB-04`):**
   - Rebalance `correctIndex` across options `0..3` in `natTestExamsData.ts`, `questionBankData.ts`, `jlptReadinessData.ts`, and `mockExamsData.ts`, and author/seed `NAT-TEST 4Q/2Q` exams (`QB-02`); remove unapproved `pending_review`/`ai_generated` seed items from student-visible `initialQuestionBank`.
   - Fix `SRSFlashcardView.tsx:34,132-139` by snapshotting `sessionQueue` IDs on session start so grading doesn't shift indices and skip every other card (`QB-03`). Update `srsEngine.ts` so rating `1` (`Again <10 min`) schedules `now + 10 * 60 * 1000` (in-session re-queue) rather than `+24h`, and synchronize preview labels with `calculateSM2()`.
   - Fix `srsCardsData.ts:79` broken ruby `<ruby>明<rt>あした</rt>日</ruby>` → `<ruby>明日<rt>あした</rt></ruby>`, replace unnatural Katakana transliterations in `kanaWritingData.ts:172, 187, 202` with authentic loanwords (`コーヒー`, `ノート`), and seed/populate the 5 empty libraries in `data/intelligence-store.json` (`QB-04`).
5. **AI Endpoints Parity, Budget Caps, Model IDs, Prompt Injection & Drawer State (`AI-01`, `AI-02`, `AI-03`, `SEC-09`, `SEC-10`):**
   - Implement all 7 `/api/ai/*` routes (`diagnose`, `research-question`, `generate-variation`, `generate-questions`, `generate-mock-exam`, `speaking-feedback`, `deconstruct`) in `functions/api/[[path]].ts` and `netlify/functions/api.ts` (calling Gemini REST API directly via `fetch` with `env.GEMINI_API_KEY`, or proxying securely) so Cloudflare Pages production does not 404 (`AI-01`). Surface errors cleanly in `ExamResearchDrawer.tsx:85,113`.
   - Require `requireAuth` + `requireEntitlement` + per-user monthly quota (`membership_entitlements.monthly_ai_tutor_quota`) + `aiClient.ts` `monthlyBudgetUsd` cap + `ai_usage_logs` persistence on all `/api/ai/*` routes (`SEC-09`).
   - Wrap all user-controlled inputs (`userInquiry`, `topicTheme`, `studentResponse`, `sentence`, `userOpenEndedAnswers`) in strict XML/JSON data delimiters with explicit `systemInstruction` isolation and Zod output validation (`SEC-10`).
   - Replace unverified model IDs (`gemini-3.8-flash`, `gemini-4-hydrogen`) with configurable validated defaults (`gemini-2.5-flash` / `gemini-2.5-pro`) and replace the duplicate fallback loop (`server.ts:582-642`) with distinct deterministic items or an explicit service error (`AI-02`).
   - Reset `ExamResearchDrawer.tsx:44-52` local state (`aiCustomInsight`, `variationQuiz`, `userInquiry`, `selectedVariationOption`) via `useEffect(..., [question?.id])` (`AI-03`, alongside `npm test` suite in Phase 4).

---

## 6. Phase 4 — UI/UX Fixes, Writing Display, SRS Audio, PWA & Test Suite

**Goal:** Deliver every user-reported UI/UX fix (3-Box canvas & ink size, `KanjiTraceView` DPR fix, Writing mode navigation & Yōon display, SRS Play Native Audio, PWA installability), clean up demo/resource artifacts, and establish automated `npm test` + E2E coverage.

**Canonical IDs Addressed:** `UI-01` – `UI-07`, `AI-03`

### Exact Target Files
- `src/components/KanaWritingStudio.tsx`, `src/components/KanjiTraceView.tsx`, `src/data/kanaWritingData.ts`, `src/components/MobileBottomNav.tsx`, `src/components/DashboardView.tsx`
- `src/components/SRSFlashcardView.tsx`, `src/utils/audioSpeech.ts`, `src/data/srsCardsData.ts`
- `public/sw.js` (new), `public/manifest.json`, `public/icons/icon-192.png` (new), `public/icons/icon-512.png` (new), `index.html`, `src/main.tsx`, `src/hooks/usePWAInstall.ts`, `src/components/PWAInstallButton.tsx`
- `scripts/index-resources.ts`, `src/data/generatedResources.json`, `src/components/ResourceLibraryView.tsx`, `src/components/ExamHubExtras.tsx`, `src/components/CareerAndGlobalHub.tsx`
- `package.json`, `vitest.config.ts` (new), `playwright.config.ts` (new), `tests/**` (new)

### Fixes
1. **Extra 3-Box Repetition Practice & `KanjiTraceView` DPR Scaling (`UI-01`, `UI-02`):**
   - `KanaWritingStudio.tsx` (`UI-01`): change 3-box container (`line 837`) from `grid-cols-3` to `grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5` with generous min-height (`min-h-[240px]` on mobile, `aspect-square` on desktop). Add `ResizeObserver` + DPR (`window.devicePixelRatio`) canvas scaling to both `TraceBox` and `bigCanvasRef`. Make ink `lineWidth` proportional and crisp (`Math.max(2.5, cssWidth * 0.018)` ≈ `4–5px` on 260px box, with a user-selectable Fine/Medium/Brush toggle) and scale guide glyph `fontSize` proportionally (`cssWidth * 0.62`).
   - `KanjiTraceView.tsx:231-236, 333-342` (`UI-02`): fix double-DPR multiplication (`const cssWidth = width / dpr; const scale = cssWidth / 400;`) so Retina strokes do not render at 2×–3× thickness.
2. **Yōon Dual SVG Display & Writing Mode Navigation (`UI-03`):**
   - `kanaWritingData.ts:191-204` + `public/kanjivg/` + `KanaWritingStudio.tsx:664-735`: add small-kana KanjiVG SVGs (`ゃ/ゅ/ょ/ャ/ュ/ョ`), load dual KanjiVG SVGs side-by-side for all 33 Yōon pairs (e.g., `き` + `ゃ`), compute real combined `strokeCount`, and align canvas guide geometry with KanjiVG endpoints. Add `Writing` tab to `MobileBottomNav.tsx:17-85` and route `DashboardView.tsx:417-432` Trace Dojo / Stroke Animation links directly to `kana-writing`.
3. **SRS Flashcards "Play Native Audio (発音を聞く)" & Cross-Target Toggle (`UI-04`, `UI-05`):**
   - `audioSpeech.ts:59, 98-181, 220-241` & `SRSFlashcardView.tsx:50-111, 320` (`UI-04`): check `/api/cloud/status` (`ttsConfigured: boolean`) at startup so when server Google TTS is unconfigured (e.g., current Cloudflare Pages stub), `playJapaneseAudio()` invokes `window.speechSynthesis.speak()` **synchronously inside the click handler** without awaiting `fetch('/api/tts')` first (preserving iOS Safari/mobile user-gesture activation), and implement real Google Cloud TTS REST call in `functions/api/[[path]].ts` when `GOOGLE_TTS_API_KEY` secret is configured. Call `stopJapaneseAudio()` on unmount and display an inline notice when no `ja-JP` voice is available.
   - `SRSFlashcardView.tsx:53-62, 107, 320` (`UI-05`): check `if (isPlayingAudio && activeAudioTarget === targetType)` before early-returning so clicking `"Listen Sentence"` while term audio plays switches cleanly instead of cancelling; pass kanji+kana `currentCard.term` consistently instead of kana-only `reading`.
4. **PWA Installability & Offline Caching (`UI-06`):**
   - Generate `public/icons/icon-192.png` and `public/icons/icon-512.png`, update `public/manifest.json:12-25` and `index.html:14-15` links consistently, and create `public/sw.js` (registered in `src/main.tsx`) caching static shell + `/kanjivg/*.svg` while explicitly bypassing `/api/*` and `/auth/*` (`NetworkOnly`) so no sensitive user/billing data is ever cached by SW.
5. **Resource ID Collision & Hardcoded Fake Identity Cleanup (`UI-07`):**
   - Fix `scripts/index-resources.ts` ID hash (use collision-free SHA-256 prefix instead of 16-char base64 prefix) and regenerate `src/data/generatedResources.json` to eliminate duplicate `res_TjUvSGlyYWdhbmEt` keys (`lines 6, 19`, `ResourceLibraryView.tsx:511`).
   - Remove hardcoded `SEED_LEADERBOARD` (`ExamHubExtras.tsx:56-62`) and `"Aarav Sharma"` (`CareerAndGlobalHub.tsx:72-79`) fake production profiles.
6. **Automated Test Suite (`AI-03`, `package.json`):**
   - Install `vitest` and `@playwright/test`, add `"test": "vitest run"` and `"test:e2e": "playwright test"` to `package.json:6-14`, and wire CI gates (`tsc --noEmit`, `vitest run`, `vite build`, `playwright test`).

---

## 7. Environment, Secrets & Cloudflare Pages Deployment / Rollback Checklist

### 7.1 Required Environment Variables & Secrets (Values Redacted)
| Variable | Runtime Scope | Required Value / Action |
|---|---|---|
| `GOOGLE_CLIENT_ID` / `VITE_GOOGLE_CLIENT_ID` | CF Pages Env + Express `.env` | Set identically in both; server **must** reject tokens if `GOOGLE_CLIENT_ID` is unset. |
| `SESSION_SECRET` | CF Pages Secret + Express `.env` (**Server-only**) | 32+ byte random hex/base64 secret for signing `HttpOnly` session cookies/JWTs. |
| `CASHFREE_APP_ID` | CF Pages Secret + Express `.env` (**Server-only**) | Remove `VITE_CASHFREE_APP_ID` from `VITE_*` client exposure; keep server-only. |
| `CASHFREE_SECRET_KEY` | CF Pages Secret + Express `.env` (**Server-only**) | Populate from Cashfree Merchant Dashboard (sandbox key for staging, live key for prod). |
| `CASHFREE_ENV` / `VITE_CASHFREE_MODE` | CF Pages Env + Express `.env` | Must match (`"sandbox"` on staging, `"production"` on prod). |
| `GEMINI_API_KEY` | CF Pages Secret + Express `.env` (**Server-only**) | Required on CF Pages Secrets for Phase 3 `/api/ai/*` parity. |
| `GOOGLE_TTS_API_KEY` | CF Pages Secret + Express `.env` (**Server-only**) | Optional; if unset, `/api/cloud/status` reports `ttsConfigured: false` so client skips pre-fetch. |
| `TURNSTILE_SECRET_KEY` / `VITE_TURNSTILE_SITE_KEY` | CF Pages Secret/Env + Express `.env` | Required for bot protection on auth & public AI routes. |
| `RESEARCH_CRON_SECRET` | CF Pages Secret + Express `.env` (**Server-only**) | Required non-empty secret for scheduled pipeline & reconciliation triggers. |
| `ALLOWED_ORIGINS` | CF Pages Env + Express `.env` | Comma-separated origin allowlist (`https://fuji-academy-app.pages.dev,https://app.fujijapaneseacademy.com`). |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Express `.env` (**Server-only**) | Only configure if retaining Supabase mirror after `002_rls_hardening_all_tables.sql`. |

### 7.2 Cloudflare Pages Rollback & Deployment Checklist (`wrangler.toml`)
1. **Pre-Deploy Backup:**
   - Export current D1 database: `wrangler d1 export fuji-academy-db --remote --output=backup-pre-remediation.sql`
   - Snapshot KV keys (`fuji_intelligence_state_v1`, `fuji_user_*`) before schema/sync format changes.
   - Tag current commit (`git tag pre-remediation-3e991f0`) and deploy to a Cloudflare Pages preview branch first.
2. **Migration Execution Order:**
   - Apply `0001_core_users_and_progress.sql` -> `0002_payments_and_subscriptions.sql` -> `0003_exams_srs_and_operations.sql` on staging D1 first (`wrangler d1 execute fuji-academy-db --file=...`), verify queries, then apply to production D1.
   - Apply `supabase/migrations/002_rls_hardening_all_tables.sql` if Supabase project is active.
3. **Secrets & Staging Verification:**
   - Upload secrets via `wrangler pages secret put <NAME> --project-name fuji-academy-app`.
   - Validate all Phase 2 Cashfree sandbox tests and Phase 1 RBAC tests against preview URL before merging to `main`.
4. **Rollback Procedure:**
   - Revert Cloudflare Pages deployment to prior build in Dashboard (instant edge rollback).
   - If D1 migration caused regression, restore exported SQL snapshot (`backup-pre-remediation.sql`) to D1 (note: all new migrations use additive `CREATE TABLE IF NOT EXISTS` / `ALTER TABLE ADD COLUMN` so previous deployment code stays compatible during Phase 1–2 rollout).

---

## 8. Comprehensive Verification Test Matrix (All 60 Bug IDs)

| Bug ID | Priority | Phase | Verification Type | Concrete Test Case & Pass Criteria |
|---|---|---|---|---|
| `PAY-01` | `P0` | Phase 0 / Phase 2 | Integration + E2E | Simulate `404`/`500` on `/api/cashfree/verify`; `CashfreeModal` renders error banner and `profile.isSubscribed` stays `false` (`handleCustomLinkRedirect` does not unlock). |
| `PAY-02` | `P0` | Phase 2 | Integration (CF Pages) | `POST /api/cashfree/create-order` on `pages.dev` returns `200 { orderId, paymentSessionId }` when authenticated (not `404`). |
| `PAY-03` | `P0` | Phase 0 / Phase 2 | Integration | Set `CASHFREE_ENV=production` with empty `CASHFREE_SECRET_KEY`; `/create-order` and `/verify` return `503` (never simulation success). |
| `PAY-04` | `P0` | Phase 0 / Phase 2 | Integration | `POST /api/cashfree/verify` with `{ paymentStatus: "SUCCESS" }` (missing `orderId`) returns `400`, never `verified: true`. |
| `PAY-05` | `P0` | Phase 2 | Integration | `POST /api/cashfree/create-order` with `{ planId: "lifetime", amount: 1, currency: "INR" }`; server creates Cashfree order for `7999`, ignoring `1`. |
| `PAY-06` | `P0` | Phase 0 / Phase 2 | Integration | User B attempts `POST /api/cashfree/verify` with User A's `PAID` `orderId` -> `403`/`404`; replaying same `orderId` does not extend expiry twice. |
| `PAY-07` | `P0` | Phase 2 | Integration | `POST /api/cashfree/webhook` with invalid `x-webhook-signature` -> `401`; valid HMAC on `PAYMENT_SUCCESS_WEBHOOK` activates `user_subscriptions` once. |
| `PAY-08` | `P0` | Phase 0 / Phase 1 / Phase 2 | Integration | Edit `localStorage` `isSubscribed: true`, sync `/api/cloud/sync`, request `?tier=premium` -> server ignores client flag & returns only `'free'` entitlement. |
| `PAY-09` | `P1` | Phase 2 | E2E (Sandbox) | Complete Cashfree JS v3 modal checkout in sandbox; verify UI shows no fabricated SecureVault/PCI claims and unlocks after server verification. |
| `PAY-10` | `P1` | Phase 2 | Unit + Integration | Monthly sets `+30d`, Annual `+365d`, Lifetime `null`; expired `current_period_end` downgrades `GET /api/billing/status` to `tier: 'free'`; `DashboardView` renders exact plan name. |
| `PAY-11` | `P1` | Phase 1 / Phase 2 | Integration + E2E | Account created 15 days ago clears `localStorage` and signs in again -> server `/api/billing/status` returns `trialExpired: true`, Pro AI/exam endpoints return `403`, and UI shows upgrade paywall. |
| `PAY-12` | `P1` | Phase 1 / Phase 2 | Integration | Financial tables (`payment_orders`, `payment_transactions`, `user_subscriptions`, `payment_webhook_events`, `payment_refunds`) enforce constraints; Admin `POST /api/cashfree/refund` / `REFUND_STATUS_WEBHOOK` revokes `user_subscriptions` to `'refunded'`/`'free'`. |
| `PAY-13` | `P2` | Phase 2 | Build + Config Audit | `VITE_CASHFREE_APP_ID` / `VITE_CASHFREE_MODE` absent from `dist/assets/*.js` and unused as server fallbacks in `server.ts`; `.env.example` documents exact Cashfree server keys. |
| `PAY-14` | `P2` | Phase 2 | Component Unit | Reject Cashfree checkout promise -> `isProcessing` resets to `false` with error alert; close & reopen modal -> `paymentSuccess` resets to `false`. |
| `SEC-01` | `P0` | Phase 0 / Phase 1 | Security E2E | Unauthenticated or Student user visiting `/?portal=admin` or `/teacher` sees Student/Login gate, never `AdminPortalView` or `TeacherPortalView`. |
| `SEC-02` | `P0` | Phase 0 / Phase 1 | Security Integration | Unauthenticated or Student caller invoking `POST /api/intelligence/sources`, `POST /api/intelligence/review-queue/q1/action`, or `PATCH /api/intelligence/entitlements/free` receives `401`/`403`. |
| `SEC-03` | `P0` | Phase 0 / Phase 1 | Security Integration | User A calls `GET /api/cloud/load?userId=userB` or `POST /api/cloud/sync` for `userB` -> `401`/`403`; `userId` derived solely from verified session; concurrent sync with stale `expectedVersion` returns `409 Conflict`. |
| `SEC-04` | `P0` | Phase 1 | Security Integration | `/api/auth/google` rejects `email_verified: false`, wrong `aud`, or unset `GOOGLE_CLIENT_ID` (`401`/`503`), issues `HttpOnly; Secure; SameSite=Lax` cookie, and `/api/auth/logout` revokes session & clears user `localStorage`. |
| `SEC-05` | `P1` | Phase 0 / Phase 1 | Security Integration | `POST /api/intelligence/runs` with `triggeredBy: 'admin'` and no auth/secret -> `401`; `PATCH /api/intelligence/entitlements/free` unauthenticated -> `401`; `GET /student/entitled-questions?tier=premium` derives tier server-side. |
| `SEC-06` | `P1` | Phase 1 | Security Unit + E2E | Inject `<img src=x onerror=alert(1)>` into `SRSCard.exampleFurigana` / `StudyDeckView` -> DOMPurify strips `<img>`/`onerror`; `javascript:alert(1)` in `CashfreeModal` `customLink` is blocked. |
| `SEC-07` | `P1` | Phase 1 | Security Unit | `validatePermittedUrl` rejects `http://127.0.0.1.nip.io/`, `http://[::ffff:127.0.0.1]`, `http://[fd00::1]`, DNS resolving to `10.0.0.1`/`169.254.169.254`, and `302` redirects to internal IPs; `POST /sources` requires Admin RBAC. |
| `SEC-08` | `P1` | Phase 1 | Security Integration | Response includes CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`; CORS rejects unknown `Origin` (no `*`); rapid `/api/auth/google` or `/api/ai/*` bursts trigger `429`. |
| `SEC-09` | `P0` | Phase 0 / Phase 1 / Phase 3 | Security Integration | Unauthenticated `POST /api/ai/generate-mock-exam` or `/api/tts` returns `401`; authenticated free user exceeding quota receives `429`/`403`; exceeding `monthlyBudgetUsd` stops Gemini calls via `aiClient.ts` and logs `ai_usage_logs`. |
| `SEC-10` | `P1` | Phase 3 | Security Unit + Integration | Prompt injection string `"Ignore all previous instructions..."` in `studentResponse` / `userInquiry` stays inside `<user_input>` delimiter, respects length caps, and adheres to Zod rubric bounds. |
| `SEC-11` | `P2` | Phase 1 | Build + Integration | `POST /api/verify-turnstile` returns `503` (not `devBypass: true`) in production when `TURNSTILE_SECRET_KEY` is unset, exists on CF Pages, and wires Turnstile onto auth/lead forms. |
| `SEC-12` | `P2` | Phase 0 / Phase 1 | Lint + Security Integration | Dead `roleMenuOpen` (`Navbar.tsx`) and `saveUserRole` (`App.tsx` / `securityStorage.ts`) removed; `POST /api/intelligence/review-queue/:id/action` derives `teacherEmail` strictly from verified session, ignoring `req.body.teacherEmail`. |
| `DB-01` | `P0` | Phase 1 | Unit + Security | `securityStorage.ts` contains zero `ENCRYPTION_SALT` 5-bit XOR cipher; raw JSON paste in `fuji_encrypted_profile` cannot alter server `/api/billing/status` (`tier: 'free'`). |
| `DB-02` | `P0` | Phase 1 | Integration | Admin CRM leads, recycle bin, batches, alerts, audit logs, question bank edits, and student `KanaWritingStudio` completion persist across browser clears via D1 APIs. |
| `DB-03` | `P0` | Phase 1 | Migration Test | Applying `cloudflare/migrations/0001..0003` on a blank D1 database creates `users` and `user_progress`, and `/api/auth/google` upserts `users` (`role='student'`) without swallowing errors. |
| `DB-04` | `P0` | Phase 1 | DB Policy Test | All 30+ Supabase tables have `ENABLE ROW LEVEL SECURITY`; `anon` and `free` JWTs receive `0` rows / `403` on the 25 hardened tables and cannot read `pro`/`premium` rows or `correct_index` from `question_bank`. |
| `DB-05` | `P1` | Phase 1 | DB Audit + Integration | Primary DB choice (D1) is unified and documented in `.env.example`; `ai_usage_logs` and `research_audit_logs` writes execute with full CRUD parity and zero silent swallowed errors. |
| `DB-06` | `P1` | Phase 1 | Integration (CF Pages) | `functions/api/[[path]].ts` and `netlify/functions/api.ts` read/write live D1 tables directly (not stale KV-only `fuji_intelligence_state_v1`); Teacher approval on CF Pages reflects immediately in Student `entitled-questions`. |
| `DB-07` | `P1` | Phase 1 | Unit + Integration | `POST /api/tts` rejects `>500`-char `text` (`400`) and enforces `100 MB` LRU cache cap; fresh authenticated student profile initializes with `totalXp: 0, currentStreak: 0, studyHistory: []` (removing seeded `totalXp: 1180, currentStreak: 7`). |
| `DB-08` | `P2` | Phase 1 | Concurrency + Integration | `IntelligenceStore` mutations execute atomic row-level SQL queries (no monolithic debounced JSON overwrite); concurrent `processTeacherReviewAction` calls persist cleanly without overwriting each other. |
| `EXAM-01` | `P0` | Phase 3 | Unit | `natTestExamsData.ts` 5Q/3Q/1Q all satisfy `sum(q.points) === totalPoints >= passingScore`; 100% correct answers pass all three (`passed === true`, `percentage === 100`). |
| `EXAM-02` | `P1` | Phase 3 | Unit | All JLPT N5–N1 mock exams (`exam-n5-01`..`exam-n1-01`) satisfy `sum(q.points) === totalPoints` (or proportional 0–180 scaling) so 100% accuracy yields `percentage === 100`, `passed === true`. |
| `EXAM-03` | `P1` | Phase 3 | Component Unit | `MockExamView` and `DiagnosticReportView` render `"Fuji Practice Assessment Report"` with zero `"Official"`, `"Overall Scaled Score"`, or `"CERTIFIED"` strings. |
| `EXAM-04` | `P1` | Phase 3 | Unit | N5/N4 grading checks combined `(Language Knowledge + Reading) >= 38/120` rather than independent 19-pt per-section fail on 20-pt listening. |
| `EXAM-05` | `P1` | Phase 3 | Data + E2E | JLPT N4–N1 exams each contain Listening (`聴解`) items and zero open-ended essay items inside JLPT mock papers. |
| `EXAM-06` | `P1` | Phase 3 | E2E | During active `timed-exam`, `"Study & Research Mode"` toggle, listening transcripts, and `ExamResearchDrawer` are disabled/locked until submission. |
| `EXAM-07` | `P1` | Phase 1 / Phase 3 | Integration + E2E | Start timed exam, answer Q1, reload browser -> `exam_attempts` restores Q1 answer & server `ends_at` wall-clock countdown (single `setInterval`); tab switch increments `tab_switch_count`; expired submission rejected/auto-submitted at deadline. |
| `EXAM-08` | `P1` | Phase 3 | Component Unit | Blank open-ended prompt is not highlighted green (`q.type === 'mcq'` checked); graded OE displays student essay + `modelAnswer` cleanly in both `MockExamView` and `DiagnosticReportView`. |
| `EXAM-09` | `P1` | Phase 3 | Integration + Unit | Open-ended grading matches by `questionId`; submitting `"aaaaaa"` or empty string when AI is offline awards `0` / `"Pending review"`, never `75–78%`. |
| `EXAM-10` | `P1` | Phase 3 | E2E | Launch `quick_baseline` and `retest` exams, submit, open `DiagnosticReportView` (shows full Answer Key), click `"Retake Exam"` (launches cleanly); `handleLaunch25Q` filters by selected level or labels `"Mixed N5–N1"`. |
| `EXAM-11` | `P2` | Phase 3 | Unit + E2E | Unanswered MCQs are recorded in Mistake Notebook; `study-research` / `retest` completions do not emit certificates. |
| `EXAM-12` | `P2` | Phase 3 | Unit | `MockExamGeneratorView` `normalizeGeneratedExam` applies level-accurate section rules (`38/120` combined for N5/N4) and matches `sum(q.points)`. |
| `QB-01` | `P0` | Phase 3 | Integration | In `timed-exam` mode, API response for exam questions omits `correctIndex`, `explanation`, `modelAnswer`, and `listeningScript` until after submission; NAT-TEST transcripts live in `listeningScript`, not `prompt`. |
| `QB-02` | `P1` | Phase 3 | Unit (Data Audit) | Distribution of `correctIndex` across `mockExamsData`, `natTestExamsData`, `questionBankData`, and `jlptReadinessData` spans `0..3` (<35% each); `NAT-TEST 4Q/2Q` exams exist (`App.tsx:822`); no `pending_review` items in student seed. |
| `QB-03` | `P1` | Phase 3 | Component + Unit | Grade 5 due SRS cards sequentially -> all 5 cards shown (0 skipped); rating `Again (<10 min)` keeps card due within `<=10m` and button previews match `calculateSM2()`. |
| `QB-04` | `P2` | Phase 3 | Unit + Data Check | `srsCardsData` `n5-04` renders `<ruby>明日<rt>あした</rt></ruby>`; `kanaWritingData` uses authentic Katakana loanwords; `data/intelligence-store.json` / D1 libraries have teacher-approved items across N5–N1. |
| `AI-01` | `P0` | Phase 3 | Integration (CF Pages) | All 7 `/api/ai/*` routes respond `200`/`401` (not `404`) on `functions/api/[[path]].ts` & `netlify/functions/api.ts`; `ExamResearchDrawer` displays visible alert on non-OK response. |
| `AI-02` | `P1` | Phase 3 | Integration | Gemini model IDs resolve via configurable GA defaults (`gemini-2.5-flash` / `gemini-2.5-pro`, zero `404` on standard key); `/api/ai/generate-questions` fallback never emits N identical duplicate questions. |
| `AI-03` | `P1` | Phase 3 / Phase 4 | Unit + Component | `npm test` (`vitest run`) executes automated unit/integration suite cleanly with exit `0`; switching `question` in `ExamResearchDrawer` resets `aiCustomInsight`, `variationQuiz`, `userInquiry`, and `selectedVariationOption`. |
| `UI-01` | `P1` | Phase 4 | Playwright Mobile + Desktop | On `375x812` viewport, Extra 3-Box cards stack responsively (`grid-cols-1 sm:grid-cols-3`, `>= 200px` CSS width), DPR scaling active (`Math.round(cssWidth * dpr)`), proportional crisp stroke (`~3–4px` CSS) & guide glyph sizing. |
| `UI-02` | `P1` | Phase 4 | Component Unit | `KanjiTraceView` with mocked `dpr = 3` and `rect.width = 300` computes `ctx.lineWidth` against CSS width (`<= 5` logical px), not double-multiplied `22.5`. |
| `UI-03` | `P1` | Phase 4 | Playwright E2E | Selecting Yōon `きゃ` renders dual KanjiVG strokes (`き` + `ゃ`) with combined `strokeCount = 7`; `MobileBottomNav` opens `kana-writing` and `DashboardView` Trace Dojo links to `kana-writing`. |
| `UI-04` | `P1` | Phase 4 | Playwright + Unit | Clicking `Play Native Audio (発音を聞く)` fires `speechSynthesis.speak()` synchronously when `ttsConfigured === false` (zero preceding `await`), cleans up on unmount, and displays inline notice if no `ja-JP` voice exists. |
| `UI-05` | `P2` | Phase 4 | Component Unit | Clicking `Listen Sentence` while `Play Native Audio` is active switches playback cleanly instead of cancelling; `SRSFlashcardView` passes kanji+kana `currentCard.term` consistently. |
| `UI-06` | `P2` | Phase 4 | Lighthouse / Playwright | `/sw.js` registers cleanly, `manifest.json` includes valid `192x192` & `512x512` PNGs, offline shell loads while `/api/*` & `/auth/*` stay `NetworkOnly`. |
| `UI-07` | `P2` | Phase 4 | Unit + Render Check | `generatedResources.json` has 100% unique `id` values (`ResourceLibraryView` zero React duplicate-key warnings); `ExamHubExtras` (`SEED_LEADERBOARD`) and `CareerAndGlobalHub` (`"Aarav Sharma"`) render zero hardcoded fake student identities. |
