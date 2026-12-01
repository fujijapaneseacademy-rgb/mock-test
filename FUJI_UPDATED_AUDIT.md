# Fuji Japanese Academy — Updated Production Verification Audit

**Audit Date:** 30 November 2026  
**Target Workspace:** `c:\Users\CSC\Downloads\fuji-japanese-academy`  
**Live Deployment Target:** `https://fuji-academy-app.pages.dev/` (configured via `wrangler.toml`: `name = "fuji-academy-app"`, `pages_build_output_dir = "dist"`)  
**Git Branch & Commit:** `main` (`origin/main`, `mobile_figma_ui_ux` all at `HEAD` `3e991f0b9437f32c142b99dfb18094917f0e93ed` — *"feat: add Kana Writing Studio, Exam Hub Extras, and KanjiVG assets"*)  
**Working Tree State:** 8 uncommitted modified tracked files (`src/components/KanaWritingStudio.tsx`, `src/components/KanjiTraceView.tsx`, `src/components/Navbar.tsx`, `src/components/ResourceLibraryView.tsx`, `src/components/SRSFlashcardView.tsx`, `src/data/generatedResources.json`, `src/index.css`, `src/utils/audioSpeech.ts`) + untracked `public/downloads/N5/` (2 PDFs) and `public/kanjivg/` (142 `.svg` files)  
**Verified Build Artifact:** `dist/` built `2026-11-28 09:20:35` (`dist/assets/index-guh2uhf6.js`, `dist/assets/index-aUS2hzEs.css` — string-verified to contain uncommitted UI strings `"Writing & Kana"`, `"Extra 3-Box"`, and `"Playing Pronunciation"`)  
**Overall Release Readiness:** **NOT READY FOR PRODUCTION PAYMENTS, AUTHENTICATED MULTI-USER ACCESS, OR OFFICIAL-STYLE EXAM CERTIFICATION.**

---

## 1. Executive Summary & Verification Scope

This audit verifies every claim in the external **Fuji Japanese Academy – Application Audit Report** (`c:\Users\CSC\Downloads\Fuji_App_Audit_Report_2026-11-30.md`, dated 30 November 2026) and the stale internal **Repository Audit** (`FUJI_RESEARCH_AUDIT.md`, dated 2026-11-25) directly against the live source code on `main` (`3e991f0` + uncommitted working tree edits) and the built `dist/` bundle.

### 1.1 Evolution Since the Audited Snapshots
1. **Vs. `Fuji_App_Audit_Report_2026-11-30.md` (52-file `fuji-japanese-academy.zip`):** The repository has expanded to 92+ tracked files (254 non-`.git`/non-`node_modules` files), adding the Autonomous JLPT Research & Intelligence Engine (`server/routes/intelligenceRoutes.ts`, `server/agents/*`, `server/db/intelligenceStore.ts`), Cloudflare Pages Functions (`functions/api/[[path]].ts`), Netlify Functions (`netlify/functions/api.ts`), Cloudflare D1/KV bindings (`wrangler.toml`), SQL migrations (`cloudflare/d1_intelligence_migration.sql`, `supabase/migrations/001_fuji_intelligence_engine.sql`), Google One Tap Sign-In (`GoogleSignInButton.tsx`), and the Kana Writing Studio (`KanaWritingStudio.tsx` + `public/kanjivg/`).
2. **Vs. `FUJI_RESEARCH_AUDIT.md` (2026-11-25):** The older internal audit claimed `"Subscription & Payments ... Working (Sandbox/Live)"` (`line 36`) and `"Reading & Listening ... Working (TTS + Web Speech)"` (`line 31`). **Both claims are false or obsolete on the current codebase and Cloudflare Pages deployment:**
   - `functions/api/[[path]].ts` (the live Cloudflare Pages backend configured in `wrangler.toml`) **omits `/api/cashfree/*`, `/api/ai/*`, `/api/verify-turnstile`, `/api/download`, all `POST/PATCH /api/intelligence/*` endpoints, and real `/api/tts` synthesis**.
   - `.env` sets `CASHFREE_ENV="production"` and `CASHFREE_APP_ID=[REDACTED]`, but leaves `CASHFREE_SECRET_KEY=""` (empty), forcing Express (`server.ts`) into simulation mode while `CashfreeModal.tsx` still upgrades users unconditionally to Pro/Lifetime even on `404` or `catch`.
   - `.env` omits `GOOGLE_TTS_API_KEY`, causing `/api/tts` to return `{ fallback: true }` everywhere, while `playJapaneseAudio()` awaits `fetch('/api/tts')` before invoking `window.speechSynthesis`, breaking Safari/mobile user-gesture playback.

### 1.2 Summary of Critical Findings
- **Payments (`PAY-01`–`PAY-14`, cross-ref `FUJI_PAYMENT_AUDIT.md`):** Zero Cashfree JS v3 SDK integration, zero Cloudflare Pages payment routes (`404`), empty `CASHFREE_SECRET_KEY`, `orderId`-omission verification bypass in `server.ts:937`, client-controlled `amount`, catch-block/custom-link free upgrades in `CashfreeModal.tsx`, zero webhooks/refunds/ledger tables, and `+365 days` expiry applied to all plans (including `monthly` and `lifetime`) while `getTrialStatus()` ignores `subscriptionExpiryDate`.
- **Auth, RBAC & Security (`SEC-01`–`SEC-12`, cross-ref `FUJI_SECURITY_AUDIT.md`):** Google Sign-In issues no session cookie or JWT; Admin & Teacher portals remain wide open via `/admin`, `/teacher`, `/?portal=admin`, or `/?portal=teacher`; zero auth/RBAC middleware exists on any Express or Intelligence API; unauthenticated IDOR on `/api/cloud/load` & `/api/cloud/sync` combines with unsanitized `dangerouslySetInnerHTML` in `SRSFlashcardView.tsx` & `StudyDeckView.tsx` to create a Stored XSS chain; SSRF gaps in `validatePermittedUrl`; wildcard CORS (`*`) and missing CSP/security headers.
- **Database & Persistence (`DB-01`–`DB-08`, cross-ref `FUJI_DATABASE_AUDIT.md`):** `localStorage` with 5-bit XOR (`ENCRYPTION_SALT`) + plaintext JSON bypass remains the primary store for student, exam, CRM, batch, alert, and audit data; `users` and `user_progress` tables queried by all 3 backends have **no DDL** in any migration; Supabase RLS is disabled on 25/30 tables and only two fire-and-forget log inserts use Supabase.
- **Exam Engine & Question Bank (`EXAM-01`–`EXAM-12`, `QB-01`–`QB-04`):** NAT-TEST 5Q (`75 < 108`), 3Q (`65 < 108`), and 1Q (`40 < 126`) are **mathematically impossible to pass**; JLPT N4–N1 have 0 Listening questions, include non-JLPT essays, and sum to `100–120` against `totalPoints: 180`; mid-exam toggle to Study/Research Mode reveals `correctIndex` and transcripts; 100% of NAT-TEST, Question Bank, and Archive MCQs have `correctIndex: 0`; SRS flashcards skip every other card due to live `dueCards` recomputation.
- **User-Reported Live UI/UX Defects (`UI-01`–`UI-07`):** Extra 3-Box Repetition Practice uses cramped `grid-cols-3` boxes (`240x240` without DPR scaling) with thick `lineWidth = 7–11`, `KanjiTraceView` double-multiplies `lineWidth` by `dpr`, Yōon kana render only the first character's SVG, SRS audio breaks user gestures and mis-handles target switching, PWA lacks a service worker and `192x192`/`512x512` PNG icons, and `generatedResources.json` has a duplicate React `key`.

---

## 2. Complete 1-by-1 Audit Report Comparison Matrix

Every finding in `c:\Users\CSC\Downloads\Fuji_App_Audit_Report_2026-11-30.md` is mapped below against the current workspace (`main` `3e991f0` + uncommitted edits), classified as **Still Exists**, **Partially Changed / Still Broken**, **Fixed**, or **New Issue Discovered**.

### 2.1 Executive Summary Findings (`Fuji_App_Audit_Report_2026-11-30.md` §1, lines 15–25)

| Ref | Audit Report Finding | Classification | Current Code Evidence & Verification Notes |
|---|---|---|---|
| **§1.0** | Cashfree flow is a simulation: fabricates order, accepts `paymentStatus`, returns `verified: true` without calling Cashfree, upgrades on request failure & custom link | **Partially Changed / Still Broken** | `server.ts:866-957` now calls Cashfree `/pg/orders` *only* if both `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY` are set (currently `.env:16` has `CASHFREE_SECRET_KEY=""`), and falls back to simulation when unset or when `orderId` is omitted (`server.ts:937`). `functions/api/[[path]].ts` has **no `/api/cashfree/*` routes at all (`404`)**. `CashfreeModal.tsx:92-120` still upgrades unconditionally, including inside `catch` and `handleCustomLinkRedirect`. |
| **§1.1** | Student/Teacher/Admin is a browser-side role switch in `localStorage`, not authenticated RBAC | **Partially Changed / Still Broken** | Commit `795a6b6` removed the `Navbar.tsx` role dropdown, but `App.tsx:100-109` replaced it with URL/query switching (`/admin`, `/teacher`, `?portal=admin\|teacher`) and still calls `saveUserRole` (`App.tsx:343, 621`). Zero server-side auth or RBAC middleware exists (`server.ts`, `intelligenceRoutes.ts`). |
| **§1.2** | Records predominantly stored in `localStorage`; no DB integration or migration/schema found | **Partially Changed / Still Broken** | Added D1/KV cloud sync (`/api/cloud/load`, `/api/cloud/sync`) and intelligence SQL schemas (`cloudflare/d1_intelligence_migration.sql`, `supabase/migrations/001_fuji_intelligence_engine.sql`), but `App.tsx:330-372` & `securityStorage.ts` still use `localStorage` as primary store; CRM/Batches/Alerts/AuditLogs/QuestionBank never sync; `users`/`user_progress` DDL is missing; Supabase is unused except 2 log inserts. |
| **§1.3** | Fixed XOR (`ENCRYPTION_SALT`) described as encryption is reversible obfuscation | **Still Exists** | `src/utils/securityStorage.ts:3-46` still uses `ENCRYPTION_SALT = 'FUJI_ACADEMY_SECURE_VAULT_2026'` with 5-bit XOR (`saltCode & 0x1f`) and accepts plaintext JSON (`lines 31-33`). |
| **§1.4** | All subscription plans receive a 1-year expiry (`+365 days`), including monthly and lifetime | **Still Exists** | `src/App.tsx:590-598` and `server.ts:955, 972` still compute `Date.now() + 365 * 24 * 60 * 60 * 1000` for all plans; `getTrialStatus()` (`securityStorage.ts:103-111`) ignores `subscriptionExpiryDate`. |
| **§1.5** | JLPT results use official/certified/scaled-score language over practice points; timings/question types mismatch official JLPT | **Still Exists** | `MockExamView.tsx:592-640` & `DiagnosticReportView.tsx:102-121, 202-272` retain `"Official JLPT/NAT-TEST Performance Evaluation"`, `"Official Pass/Fail Seal"`, `"CERTIFIED"`, and `"Overall Scaled Score"`; `mockExamsData.ts` retains 25–45 min durations and N4–N1 essay items with 0 listening questions. |
| **§1.6** | AI endpoints lack auth, rate limiting, quota enforcement, or output validation | **Partially Changed / Still Broken** | `server/services/aiClient.ts` & `securityGuard.ts` added structured schemas and budget tracking *only* for Intelligence Engine agents (`server/agents/*`). All 7 `/api/ai/*` endpoints in `server.ts:59-1246` remain unauthenticated, unthrottled, prompt-injectable, and bypass `aiClient.ts`; all 7 return `404` on Cloudflare Pages. |
| **§1.7** | No automated `test` script in `package.json` | **Still Exists** | `package.json:6-14` still has no `"test"` script (`server/tests/acceptanceTest.ts` exists for Intelligence Engine only, not wired to `npm test`). |

### 2.2 Technology & Architecture Table (`Fuji_App_Audit_Report_2026-11-30.md` §3, lines 60–73)

| Area | Audit Report Finding (ZIP) | Classification | Current Code Evidence |
|---|---|---|---|
| **Frontend** | React 19, React DOM 19, TypeScript, Vite 8 | **Still Exists** | `package.json:18-39`: `react ^19.0.1`, `vite ^8.3.0`, `typescript ^7.0.2`. |
| **Backend** | Express 4 in `server.ts` | **Partially Changed / Still Broken** | `server.ts` (`express ^4.21.2`) remains, alongside `functions/api/[[path]].ts` (Cloudflare Pages, active in `wrangler.toml`) and `netlify/functions/api.ts`, creating severe route parity gaps. |
| **AI** | `@google/genai`, `GEMINI_API_KEY` | **Still Exists** | `package.json:16`: `@google/genai ^3.6.0`; `GEMINI_API_KEY` configured server-side in `.env` (not bundled in `VITE_*`). |
| **UI** | Tailwind Vite, Motion, Recharts, Lucide React | **Still Exists** | `package.json:18, 22, 23, 27`. |
| **Persistence** | `localStorage` in `securityStorage.ts` | **Still Exists** | `securityStorage.ts:1-449` remains primary client store. |
| **Authentication** | No identity provider or session flow | **Partially Changed / Still Broken** | Added Google One Tap (`/api/auth/google`) verifying via `oauth2.googleapis.com/tokeninfo`, but no session cookie, JWT, `email_verified` check, or RBAC exists. |
| **Database** | No Supabase/Firebase/ORM/migrations | **Partially Changed / Still Broken** | `@supabase/supabase-js ^2.119.2` and SQL migrations (`001_fuji_intelligence_engine.sql`, `d1_intelligence_migration.sql`) added, but `users`/`user_progress` DDL is missing and Supabase is only used for 2 audit/usage log inserts. |
| **Payment** | No Cashfree SDK/package | **Still Exists** | Neither `package.json` nor `index.html` includes Cashfree JS v3 SDK (`@cashfreepayments/cashfree-js` / `sdk.cashfree.com/js/v3/cashfree.js`). |
| **Tests** | No `test` script in `package.json` | **Still Exists** | `package.json:6-14` has no `test` script. |
| **PWA** | `manifest.json` + install UI; no SW/caching/sync | **Still Exists** | `public/manifest.json` + `PWAInstallButton.tsx` exist; `sw.js` and `192x192`/`512x512` PNG icons are absent. |
| **Env Safety** | `.env.example` only had `GEMINI_API_KEY` & `APP_URL` | **Partially Changed / Still Broken** | `.env.example` expanded; `.env` is gitignored (`git ls-files .env` empty), but `.env:18-19` defines `VITE_CASHFREE_APP_ID` / `VITE_CASHFREE_MODE` (client-prefixed, unused in `src/`, undocumented in `.env.example`). |

### 2.3 Cashfree Payment Defects (`Fuji_App_Audit_Report_2026-11-30.md` §4.2–4.3, `PAY-01`–`PAY-13`)

| Audit Report ID | Audit Report Description | Classification | Current Code Evidence |
|---|---|---|---|
| **PAY-01** (Report) | No server-to-server Cashfree order creation | **Partially Changed / Still Broken** | `server.ts:866-912` calls Cashfree `/pg/orders` when `appId && secretKey` are set (currently `CASHFREE_SECRET_KEY=""` in `.env:16` triggers simulation fallback). Cloudflare Pages (`functions/api/[[path]].ts`) has **0** Cashfree routes (`404`). |
| **PAY-02** (Report) | Client supplies `amount` | **Still Exists** | `CashfreeModal.tsx:82` sends `amount`; `server.ts:861, 878` trusts `Number(amount) || 2999`. |
| **PAY-03** (Report) | Verification trusts browser-supplied `paymentStatus` | **Still Exists** | `CashfreeModal.tsx:98` hardcodes `paymentStatus: 'SUCCESS'` and ignores response; `server.ts:937-974` returns `verified: true` whenever `secretKey` is empty OR `orderId` is omitted/empty. |
| **PAY-04** (Report) | No webhook signature verification visible | **Still Exists** | Zero matches for `webhook`, `x-webhook-signature`, or `x-webhook-timestamp` across `src/`, `server/`, `functions/`, `netlify/`. |
| **PAY-05** (Report) | Error fallback grants subscription | **Still Exists** | `CashfreeModal.tsx:107-113` `catch` block calls `setPaymentSuccess(true); onUpdateSubscription(selectedPlan, customLink);`. |
| **PAY-06** (Report) | Custom link grants access before redirect/payment | **Still Exists** | `CashfreeModal.tsx:116-120` calls `onUpdateSubscription(selectedPlan, customLink)` prior to `window.open(...)`. |
| **PAY-07** (Report) | No durable order/payment records found | **Still Exists** | No `payment_orders`, `payment_transactions`, `subscriptions`, `webhook_events`, or `refunds` tables exist in D1 or Supabase migrations; `server.ts` writes no order records. |
| **PAY-08** (Report) | Plan duration logic is incorrect (`+365 days` for all plans) | **Still Exists** | `App.tsx:590-598` & `server.ts:955, 972` add `+365 days` for `monthly`, `annual`, and `lifetime`; `getTrialStatus()` never checks expiry date (`securityStorage.ts:103-111`); `DashboardView.tsx:252-256` labels all Pro users `"Lifetime"`. |
| **PAY-09** (Report) | Payment UI claims security/tokenization not implemented in source | **Still Exists** | `CashfreeModal.tsx:135, 178, 265-333` displays `"256-bit TLS Encrypted"`, `"Payment Successfully Verified!"`, and static card `4242` / UPI `student@okhdfcbank` simulation inputs. |
| **PAY-10** (Report) | No refund, cancellation, failed, expired, or chargeback handling | **Still Exists** | Zero refund/cancellation/dispute endpoints, webhooks, or UI flows exist. |
| **PAY-11** (Report) | No idempotent webhook processing found | **Still Exists** | No webhook endpoint or `payment_webhook_events` deduplication table exists. |
| **PAY-12** (Report) | No reconciliation job or manual payment review flow found | **Still Exists** | No background reconciliation or admin order/refund inspection flow exists. |
| **PAY-13** (Report) | 14-day trial start created in local default profile | **Still Exists** | `securityStorage.ts:85-86` sets `trialStartDate: now.toISOString()` locally; clearing storage resets the trial; expired trials are never gated. |

### 2.4 Sections 5–11 Findings (`Fuji_App_Audit_Report_2026-11-30.md` §§5–11)

| Section | Audit Report Finding | Classification | Current Code Evidence |
|---|---|---|---|
| **§5 Auth & Roles** | Local role switch in `localStorage`; `Navbar.tsx` switcher; no IdP/RBAC; unprotected privileged/AI APIs | **Partially Changed / Still Broken** | `Navbar.tsx` dropdown removed in `795a6b6`, replaced by URL/query role parsing (`App.tsx:100-109`: `/admin`, `/teacher`, `?portal=admin\|teacher`) + `saveUserRole`. Zero backend auth/RBAC on `server.ts` or `intelligenceRoutes.ts`. |
| **§6 Persistence & XOR** | Profile, SRS, exams, role, QB, mistakes, batches, alerts, audit logs, study plan, custom exams in `localStorage`; `ENCRYPTION_SALT` XOR; seeded `"Fuji Scholar"` demo data | **Partially Changed / Still Broken** | `securityStorage.ts:3-46, 51-91` unchanged (5-bit XOR + plaintext JSON bypass + seeded `"Fuji Scholar"` 7-day history). Only Google-signed-in subset syncs to D1/KV (`App.tsx:272-280`), with zero auth on `/api/cloud/*`. |
| **§7 JLPT/NAT Scoring** | `"Official JLPT/NAT-TEST Performance Evaluation"`, `"Official Pass/Fail Seal"`, `"CERTIFIED"`, raw points called scaled score, 25–45m mini-exams, essays in JLPT mocks, NAT cutoff reuse | **Still Exists** | `MockExamView.tsx:216-256, 592-640`, `DiagnosticReportView.tsx:102-121`, `mockExamsData.ts:15-912`, `natTestExamsData.ts:16-542`. **Worse:** NAT-TEST 5Q/3Q/1Q exams are mathematically unpassable (`75<108`, `65<108`, `40<126`). |
| **§8 Exam Engine** | Client `setInterval` timer, component-state answers, no server snapshot/autosave/expiry, no test suite | **Still Exists** | `MockExamView.tsx:51-60, 98-124`. Additionally, `setInterval` recreates every tick (`timeRemainingSeconds` in deps), and users can switch to Study/Research Mode mid-exam (`line 454`) to view answer keys. |
| **§9 AI / Gemini** | Unauthenticated AI routes, no rate limit/quota/validation/cost caps, no teacher approval gate | **Partially Changed / Still Broken** | Intelligence Engine added `aiClient.ts` budget tracking and `agent6Review` teacher queue (`server/routes/intelligenceRoutes.ts`), **but** `/api/ai/*` routes in `server.ts` bypass them completely (no auth, no rate limit, prompt injection, and `404` on Cloudflare Pages). |
| **§10 Content, Audio & PWA** | `audioSpeech.ts` browser `ja-JP` TTS + Web Audio oscillator; `manifest.json` + install UI without SW/offline cache/sync | **Still Exists** | `audioSpeech.ts:98-241` + `SRSFlashcardView.tsx:50-111` (now worsened by awaiting `POST /api/tts` stub before `speechSynthesis`, breaking mobile Safari gestures). `sw.js` and raster PNG icons still absent. |
| **§11 Public-Site Claims** | Marketing claims on `fujijapaneseacademy.com` (98.4% vs 98%/100%, `"Cashfree Verified Admissions"`, mini-exam labels, privacy/terms pages) | **Still Exists (External Unverified)** | External marketing site not modified or fetched in read-only repo audit; app internals still contradict `"Cashfree Verified Admissions"` and `"CERTIFIED"` language. |

### 2.5 New Issues Discovered (Not Documented in `Fuji_App_Audit_Report_2026-11-30.md`)

1. **Cloudflare Pages Production Runtime Gap (`PAY-02`, `AI-01`, `DB-06`):** `functions/api/[[path]].ts` (active production backend for `fuji-academy-app.pages.dev`) returns `404` for all `/api/cashfree/*`, all 7 `/api/ai/*`, `/api/verify-turnstile`, `/api/download`, and `POST/PATCH /api/intelligence/*`, while stubbing `POST /api/tts`.
2. **`orderId`-Omission Auth/Payment Bypass in `server.ts:937` (`PAY-04`):** Omitting `orderId` skips Cashfree verification and returns `verified: true` even when production keys are configured.
3. **Unauthenticated Cloud Sync IDOR + Stored XSS Chain (`SEC-03`, `SEC-06`):** `/api/cloud/load` & `/api/cloud/sync` trust arbitrary `userId`, and `SRSFlashcardView.tsx:411` / `StudyDeckView.tsx:521` render `exampleFurigana`/`exampleJp` via `dangerouslySetInnerHTML` without sanitization.
4. **Missing `users` & `user_progress` DDL (`DB-03`) & Supabase RLS Gaps (`DB-04`):** No migration defines `users` or `user_progress`; 25/30 Supabase tables have RLS disabled.
5. **SSRF Bypass Vectors (`SEC-07`):** `validatePermittedUrl` lacks DNS resolution checks, IPv6-mapped IPv4/ULA patterns, and redirect blocking, while `POST /api/intelligence/sources` is unauthenticated.
6. **Mathematically Unpassable NAT-TEST Exams (`EXAM-01`) & 100% `correctIndex: 0` Bias (`QB-02`):** NAT-TEST 5Q/3Q/1Q sum to `75/65/40` vs `108/108/126` passing score; 100% of NAT-TEST, Question Bank, and Archive MCQs have `correctIndex: 0`.
7. **Mid-Exam Cheating Toggle (`EXAM-06`) & Open-Ended `undefined === undefined` Review Bug (`EXAM-08`):** Switching to Study/Research Mode pauses the timer and reveals answers; blank open-ended questions render green in `MockExamView`.
8. **SRS Flashcard Card-Skipping & SM-2 `"<10 min"` Bug (`QB-03`):** Recomputing `dueCards` while incrementing `currentIndex` skips every second card; `"Again (<10 min)"` schedules `+24h`.
9. **Writing Mode 3-Box Sizing, `KanjiTraceView` Double-DPR & Yōon SVG Bugs (`UI-01`–`UI-03`):** Reported live issues verified in `KanaWritingStudio.tsx`, `KanjiTraceView.tsx`, and `kanaWritingData.ts`.
10. **Duplicate React `key` in `generatedResources.json` (`UI-07`):** Truncated base64 ID collision (`res_TjUvSGlyYWdhbmEt`) on lines 6 and 19.

---

## 3. Dedicated Subsystem Verification Sections

### 3.1 Deployment & Runtime Parity Gap (Cloudflare Pages vs. Netlify vs. Express)

| Capability / Route Group | Express (`server.ts`, local/Node) | Cloudflare Pages (`functions/api/[[path]].ts` via `wrangler.toml`) | Netlify (`netlify/functions/api.ts`) |
|---|---|---|---|
| `/api/health`, `/api/cloud/status` | Implemented (`L35-56, 1347-1358`) | Implemented (`L53-70`) | Implemented (`L82-101`) |
| `/api/auth/google`, `/api/cloud/load`, `/api/cloud/sync` | Implemented (`L1285-1462`, no session/auth) | Implemented (`L72-232`, no session/auth) | Implemented (`L103-258`, no session/auth) |
| `/api/cashfree/create-order`, `/verify` | Simulated when `CASHFREE_SECRET_KEY=""` (`L860-975`) | **Missing — returns `404`** (`L351`) | **Missing — returns `404`** (`L267`) |
| `/api/cashfree/webhook`, `/refund` | **Missing** | **Missing — returns `404`** | **Missing — returns `404`** |
| `/api/ai/*` (7 endpoints) | Implemented (`L59-850, 1085-1246`, unauthenticated) | **Missing — returns `404`** | **Missing — returns `404`** |
| `/api/tts` | Google Chirp 3 HD if `GOOGLE_TTS_API_KEY` set (missing in `.env`), else `{ fallback: true }` | **Hardcoded stub** returning `{ fallback: true }` (`L234-239`) | **Hardcoded stub** returning `{ fallback: true }` (`L260-265`) |
| `/api/intelligence/*` (`GET`) | Implemented (`intelligenceRoutes.ts`) | Implemented read-only from KV snapshot (`L242-349`) | **Missing — returns `404`** |
| `/api/intelligence/*` (`POST` / `PATCH`) | Implemented (`intelligenceRoutes.ts`, unauthenticated) | **Missing — returns `404`** | **Missing — returns `404`** |
| `/api/verify-turnstile`, `/api/download` | Implemented (`L1249-1282, 1465-1483`) | **Missing — returns `404`** | **Missing — returns `404`** |

**Impact:** `wrangler.toml` deploys `dist/` and `functions/api/[[path]].ts` to `https://fuji-academy-app.pages.dev/`. Consequently, **every AI feature, Cashfree order/verify call, Google Cloud TTS synthesis, and Intelligence mutation hits `404` on the live site**, while `CashfreeModal.tsx` masks the `404` and grants free Pro access.

---

### 3.2 Payments & Subscriptions Summary (Cross-Ref: `FUJI_PAYMENT_AUDIT.md`)

*(See `FUJI_PAYMENT_AUDIT.md` for full financial/Cashfree trace and `FUJI_BUG_REGISTER.md` IDs `PAY-01`–`PAY-14`.)*
- **Credentials & Mode (`.env:15-19`):** `CASHFREE_APP_ID=[REDACTED]` (set), `CASHFREE_SECRET_KEY=""` (empty), `CASHFREE_ENV="production"`, `VITE_CASHFREE_APP_ID=[REDACTED]` (unused in `src/`), `VITE_CASHFREE_MODE="production"`. Because `server.ts:866, 937` require both `appId && secretKey`, Express enters simulation mode even with `CASHFREE_ENV="production"`.
- **Checkout Bypass (`CashfreeModal.tsx:72-120`):** No Cashfree JS v3 SDK in `package.json` or `index.html`. `handleSimulatePayment` ignores `orderRes.ok` and `verifyRes.ok`, hardcodes `paymentStatus: 'SUCCESS'`, upgrades inside the `catch` block (`L111-112`), and `handleCustomLinkRedirect` upgrades before opening `customLink` (`L118`).
- **Verification & Tampering (`server.ts:860-975`):** `/create-order` trusts client `amount`/`currency`; `/verify` falls through to `verified: true` whenever `orderId` is omitted/empty (`L937`), never checks `order_amount`/`order_currency`/user ownership/idempotency, and never persists orders.
- **Webhooks, Refunds & Expiry:** Zero webhook handlers or HMAC-SHA256 raw-body verification; zero refund/dispute/cancellation flows; `App.tsx:596` and `server.ts:955` set `+365 days` for `monthly`, `annual`, and `lifetime`; `getTrialStatus()` never checks `subscriptionExpiryDate`; `DashboardView.tsx:252-256` labels all Pro plans `"Lifetime"`; expired trials are never feature-gated; `?tier=premium` spoofing works on `/api/intelligence/student/entitled-questions`.

---

### 3.3 Authentication, RBAC & API Security Summary (Cross-Ref: `FUJI_SECURITY_AUDIT.md`)

*(See `FUJI_SECURITY_AUDIT.md` for full threat analysis and `FUJI_BUG_REGISTER.md` IDs `SEC-01`–`SEC-12`.)*
- **Client-Side Auth & Portal Access:** Google One Tap (`GoogleSignInButton.tsx` → `POST /api/auth/google`) validates `tokeninfo` once without issuing an `HttpOnly` cookie or JWT, skips `email_verified`, skips `aud` check when `VITE_GOOGLE_CLIENT_ID` is unset, and `handleSignOut` (`App.tsx:287-295`) leaves all learner/subscription data in `localStorage`. Any visitor can open `/admin`, `/teacher`, `/?portal=admin`, or `/?portal=teacher` (`App.tsx:100-109`).
- **Zero Backend RBAC & Cloud Sync IDOR:** All Express routes (`server.ts`) and Intelligence routes (`server/routes/intelligenceRoutes.ts:86-332`) lack authentication/role middleware (`triggeredBy !== 'scheduler'` bypasses `RESEARCH_CRON_SECRET` at `L161`). `/api/cloud/load` & `/api/cloud/sync` accept any `userId` across all 3 backends (`server.ts:1360-1462`, `functions/api/[[path]].ts:138-232`, `netlify/functions/api.ts:157-258`).
- **Stored XSS, SSRF & Infra Hardening:** `SRSFlashcardView.tsx:411` & `StudyDeckView.tsx:521` pass `exampleFurigana`/`exampleJp` to `dangerouslySetInnerHTML` without DOMPurify (exploitable via cloud sync IDOR). `validatePermittedUrl` (`securityGuard.ts:4-52`) lacks DNS rebinding/IPv6-mapped IPv4/ULA/redirect protections while `POST /api/intelligence/sources` is unauthenticated. CORS is `*` on serverless (`functions/api/[[path]].ts:32`, `netlify/functions/api.ts:23`), security headers/CSP (`_headers`, `helmet`) are absent, rate limiting is absent, and `/api/tts` writes unbounded files to `cache/tts/`.

---

### 3.4 Database & Client Persistence Summary (Cross-Ref: `FUJI_DATABASE_AUDIT.md`)

*(See `FUJI_DATABASE_AUDIT.md` for full inventory of all 15 `localStorage` keys and SQL tables, plus `FUJI_BUG_REGISTER.md` IDs `DB-01`–`DB-08`.)*
- **Client `localStorage` & 5-Bit XOR (`securityStorage.ts:3-46`):** Uses hardcoded `ENCRYPTION_SALT` masked to `& 0x1f` (0–31) and bypasses decryption for plaintext JSON (`L31-33`). Fifteen `localStorage` keys store profile, SRS, exams, custom exams, mistakes, study plan, roles, question bank, batches, alerts, audit logs, CRM leads, recycle bin, kana completion, and currency; Admin/Teacher/CRM/Batch/Audit data never sync to any database.
- **Cloudflare D1 & KV (`cloudflare/d1_intelligence_migration.sql`):** Defines 31 intelligence tables, explicitly skipping `users` and `user_progress` (`line 5`). No SQL migration anywhere defines `users` or `user_progress` despite active `INSERT`/`SELECT` queries in all 3 backends.
- **Supabase (`supabase/migrations/001_fuji_intelligence_engine.sql` & `intelligenceStore.ts`):** Defines 30 tables, but enables RLS on **only 5 of 30 tables** (`L551-561`) with 1 policy (`qb_student_read_approved`) that omits `membership_tier` filtering. `intelligenceStore.ts:583-589, 2956-3032` only uses Supabase for two fire-and-forget inserts (`ai_usage_logs`, `research_audit_logs`), and `.env`/`.env.example` lack `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`.

---

### 3.5 Examination Engine, JLPT/NAT Scoring & Question Bank (`EXAM-01`–`EXAM-12`, `QB-01`–`QB-04`)

Direct verification via `tsx` script and inspection of `MockExamView.tsx`, `DiagnosticReportView.tsx`, `mockExamsData.ts`, `natTestExamsData.ts`, `questionBankData.ts`, `jlptReadinessData.ts`, `srsCardsData.ts`, `srsEngine.ts`, and `data/intelligence-store.json`:

1. **Unpassable NAT-TEST Exams (`EXAM-01`, P0):**
   - `exam-nat-5q-01` (`natTestExamsData.ts:16-18`): `passingScore: 108`, `totalPoints: 180`, actual question points sum = **75** (6 questions).
   - `exam-nat-3q-01` (`natTestExamsData.ts:253-255`): `passingScore: 108`, `totalPoints: 180`, actual question points sum = **65** (5 questions).
   - `exam-nat-1q-01` (`natTestExamsData.ts:450-452`): `passingScore: 126`, `totalPoints: 180`, actual question points sum = **40** (3 questions; plus `nat-1q-s1` max = `10 < section.passingScore = 15`).
   - Meanwhile `App.tsx:822` exposes `4Q` and `2Q` level buttons that have **zero** backing exams in `natTestExamsData.ts`.
2. **JLPT Total Points & Cutoff Mismatches (`EXAM-02`, `EXAM-04`, `EXAM-05`, P1):**
   - `mockExamsData.ts` sets `totalPoints: 180` across N5–N1, while actual question sums are **N5=160 (9Q), N4=100 (5Q), N3=110 (5Q), N2=105 (4Q), N1=120 (4Q)** (`exam-n5-01` even defines four 60-pt sections totaling `240`). `MockExamView.tsx:253-254` divides raw `totalEarned` by `180`, depressing 100% N4 accuracy to `100/180` (`56%`).
   - `MockExamView.tsx:216-250` checks `>= 19` independently per section, ignoring N5/N4's combined `38/120` Language Knowledge + Reading rule (causing N5 `n5-s3`, a single 20-pt listening item with 19-pt cutoff, to be all-or-nothing).
   - N4–N1 exams contain **0 Listening questions** and replace Section 3 with AI-graded open-ended writing (`記述`), which is not part of official JLPT.
3. **Misleading Official/Scaled Labels (`EXAM-03`, P1):** `MockExamView.tsx:592-640` and `DiagnosticReportView.tsx:102-121, 202-272` display `"Official JLPT/NAT-TEST Performance Evaluation"`, `"Official Pass/Fail Seal"`, `"CERTIFIED"`, and `"Overall Scaled Score"` over raw sums.
4. **Mid-Exam Cheating & State Loss (`EXAM-06`, `EXAM-07`, P1):** Clicking `"Study & Research Mode"` (`MockExamView.tsx:453-475, 882`) pauses the timer, reveals `listeningScript` (`L957`), unlocks unlimited audio replays, and opens `ExamResearchDrawer` with `correctIndex` & explanations. `mcqAnswers`, `openEndedAnswers`, and `timeRemainingSeconds` are ephemeral React state (lost on refresh), `setInterval` recreates every second (`L98-111`), `isTimerPaused` (`L56`) has no UI toggle, and there is no `visibilitychange` tracking.
5. **Open-Ended Review & Fallback Scoring Bugs (`EXAM-08`, `EXAM-09`, P1):** `MockExamView.tsx:792, 840` checks `mcqAnswers[q.id] === q.correctIndex`, which evaluates `undefined === undefined` (`true`) for open-ended items, coloring blank essays green. `DiagnosticReportView.tsx:318-340` marks all open-ended items red (`isCorrect = false`). `MockExamView.tsx:343-354` matches critiques by exact `questionPrompt` string, and `server.ts:165` fallback awards `75–78%` to any string with `length > 5` (e.g., `"aaaaaa"`).
6. **Ephemeral Exam Loss, Generator & Retake/Mistake Issues (`EXAM-10`–`EXAM-12`):** `quick_baseline_*` and `*-retest-*` exams are not stored in `customExams`, breaking Report Answer Key & Retake (`App.tsx:667-672`, `MockExamView.tsx:720-748`); `ExamHubExtras.handleLaunch25Q` (`L85-95`) mixes N5–N1 questions under `level: 'N5'`; `MockExamGeneratorView.tsx:149-155, 222-240` sets every generated section to `60` pts / `19` cutoff; `recordMistakesFromExam` (`securityStorage.ts:270`) skips unanswered MCQs.
7. **Question Bank & SRS Data Integrity (`QB-01`–`QB-04`):**
   - **Client Answer Key Exposure (`QB-01`, P0):** `correctIndex`, `explanation`, `modelAnswer`, `listeningScript`, and `researchData` ship to the browser before submission; NAT-TEST listening prompts (`natTestExamsData.ts:212, 409, 542`) literally print the transcript in `prompt`.
   - **`correctIndex: 0` Bias (`QB-02`, P1):** 14/14 (`100%`) NAT-TEST MCQs, 12/12 (`100%`) `questionBankData.ts` MCQs, 10/10 (`100%`) `jlptReadinessData.ts` MCQs, and 14/21 (`67%`) `mockExamsData.ts` MCQs have `correctIndex === 0` (`0%` option 4).
   - **SRS Card-Skipping & SM-2 Bug (`QB-03`, P1):** `SRSFlashcardView.tsx:34, 132-139` recomputes `dueCards` on every render while incrementing `currentIndex`, skipping every second card; `"Again (<10 min)"` (`L449`) calls `calculateSM2(card, 1)` (`srsEngine.ts:24-25, 54`), setting `interval = 1` (`+24 hours`).
   - **Content & Library Gaps (`QB-04`, P2):** `srsCardsData.ts:79` (`n5-04`) has `<ruby>明<rt>あした</rt>日</ruby>` (missing `日` inside `<ruby>`); `kanaWritingData.ts:172, 187, 202` transliterates native Japanese words into Katakana (`ニホン`); `data/intelligence-store.json` has only 5 questions (`1 approved`, `1 pending_review`, `3 rejected`) and `0` items in all 5 linguistic libraries.

---

### 3.6 AI Integrations & Endpoints (`AI-01`–`AI-03`, `SEC-09`–`SEC-10`)

- **No Client Secret Leak:** `GEMINI_API_KEY` is server-only (not in `VITE_*` or `dist/assets/index-guh2uhf6.js`).
- **Production `404` (`AI-01`, P0):** All 7 `/api/ai/*` endpoints (`/diagnose`, `/research-question`, `/generate-variation`, `/generate-questions`, `/generate-mock-exam`, `/speaking-feedback`, `/deconstruct`) return `404` on Cloudflare Pages (`functions/api/[[path]].ts`) and Netlify (`netlify/functions/api.ts`). `ExamResearchDrawer.tsx:85, 113` ignores non-OK responses silently.
- **Unauthenticated & Unbudgeted in Express (`SEC-09`, P0):** `server.ts:59-1246` exposes all 7 `/api/ai/*` endpoints and `/api/tts` with zero auth, zero rate limits, and raw `ai.models.generateContent` calls that bypass `callGeminiStructured` (`server/services/aiClient.ts:33-123`) budget caps and `ai_usage_logs`.
- **Prompt Injection (`SEC-10`, P1):** `examTitle`, `userOpenEndedAnswers`, `userInquiry`, `topicTheme`, `pinnedStudyPatterns`, `pinnedKanji`, `studentResponse`, and `sentence` are interpolated raw into prompts (`server.ts:85-104, 259, 704-714, 1102-1105, 1209`); `sanitizeExternalText` (`securityGuard.ts:92-105`) only strips HTML tags.
- **Model IDs & Duplicate Fallback (`AI-02`, P1):** `gemini-3.8-flash` (`server.ts:137, 298, 387, 516`, `agent2Document.ts:69`, `agent3Pattern.ts:67`, `agent5Validator.ts:95`, `competitorIntel.ts:49`) and `gemini-4-hydrogen` (`server.ts:730`, `agent4Generator.ts:95`) risk `404` outside AI Studio proxies; `server.ts:582-642` falls back to generating `requestedCount` identical copies of one hardcoded question.

---

### 3.7 User-Reported Live UI/UX Issues on `https://fuji-academy-app.pages.dev/` (`UI-01`–`UI-07`)

1. **Writing Mode / Extra 3-Box Repetition Practice (`UI-01`, P1 — `KanaWritingStudio.tsx:80-189, 248-301, 735-785, 815-867`):**
   - `grid-cols-3 gap-3 sm:gap-4` (`L837`) squeezes 3 boxes into ~90–105px each on mobile (~375px viewport).
   - `TraceBox` hardcodes `width={240} height={240}` with **no `window.devicePixelRatio` scaling** and thick `ctx.lineWidth = e.pointerType === 'pen' && e.pressure > 0 ? Math.max(4, e.pressure * 11) : 7` (`L126`), rendering ~10.8px–17px strokes on desktop upscaling and blurry coarse ink on Retina mobile.
   - Guide glyph (`L168`) uses fixed `text-7xl sm:text-8xl` instead of proportional container sizing; top Big Canvas (`L248-301, 774-784`) also lacks DPR scaling (`380x380`, `lineWidth = 10`).
2. **`KanjiTraceView` Double-DPR Ink Thickness (`UI-02`, P1 — `KanjiTraceView.tsx:231-236, 333-342`):**
   - Sets `width = rect.width * dpr`, calls `ctx.scale(dpr, dpr)` (`L340`), and then sets `ctx.lineWidth = 10 * (width / 400)` (`L232`), multiplying stroke width by `dpr` twice (2×–3× thicker ink on HiDPI displays).
3. **Yōon Kana SVG & Writing Mode Navigation (`UI-03`, P1 — `kanaWritingData.ts:191-204`, `MobileBottomNav.tsx:17-85`, `DashboardView.tsx:417-432`):**
   - All 33 Yōon digraphs (`きゃ`, `しゃ`, etc.) set `kanjivgHex: toHex(c[0])` and `strokeCount: 5`, showing only the first character's stroke diagram; `public/kanjivg/` omits small `ゃ/ゅ/ょ/ャ/ュ/ョ`.
   - `KanaWritingStudio.tsx:735` overlays an OS `font-serif` ghost glyph that can diverge from KanjiVG stroke endpoints (`L345` `startDist > 34`).
   - `MobileBottomNav.tsx` omits `kana-writing`, and `DashboardView.tsx:417-432` routes `Stroke Animation` / `Trace Dojo` to `StudyDeckView` rather than `KanaWritingStudio`.
4. **SRS Flashcards "Play Native Audio (発音を聞く)" (`UI-04`, P1 & `UI-05`, P2 — `SRSFlashcardView.tsx:50-111, 320`, `audioSpeech.ts:98-181, 220-241`):**
   - `playJapaneseAudio()` awaits `POST /api/tts` (`L231`) *before* calling `playWithSpeechSynthesis()` (`L240`). Because Cloudflare Pages returns `{ fallback: true }` JSON (and Express lacks `GOOGLE_TTS_API_KEY`), the `await fetch` expires the synchronous user-gesture token on iOS/mobile Safari, blocking `speechSynthesis.speak()` on the first tap and latching `ttsUnavailable = true` (`L106, 112`).
   - `SRSFlashcardView.tsx:94` discards the `boolean` return value, showing zero error/fallback notice when no `ja-JP` voice is installed; `handlePronounce` (`L53-62`) cancels instead of switching when tapping `Listen Sentence` while term audio is playing; `L107, 320` speaks `reading` instead of `term`; no unmount `stopJapaneseAudio()` cleanup exists.
5. **PWA Install & Offline Support (`UI-06`, P2 — `public/manifest.json:12-25`, `index.html:14-15`, `PWAInstallButton.tsx:54`):**
   - Zero service worker (`sw.js`) or `navigator.serviceWorker.register` call exists anywhere in the repo, blocking Chromium `beforeinstallprompt` and offline caching despite UI copy claiming `"offline capability"`.
   - `manifest.json` declares only `/icon.svg` (`image/svg+xml`), lacking `192x192` and `512x512` PNG icons (`public/fuji-logo.png` is `156x176`).
6. **Duplicate React `key` & Hardcoded Mock UI Data (`UI-07`, P2 — `generatedResources.json:6, 19`, `ResourceLibraryView.tsx:511`, `ExamHubExtras.tsx:56-62`, `CareerAndGlobalHub.tsx:72-79`):**
   - `generatedResources.json` lines 6 and 19 share identical `"id": "res_TjUvSGlyYWdhbmEt"` (truncated base64 collision on `"N5/Hiragana-..."`), causing duplicate React keys in `ResourceLibraryView.tsx:511`.
   - `ExamHubExtras.tsx:56-62` renders fake `SEED_LEADERBOARD` entries (`"Ananya R."`, `"Karthik N."`) as `"Live 7-Day Leaderboard"`; `CareerAndGlobalHub.tsx:72-79` hardcodes `"Aarav Sharma"`.

---

## 4. Static Checks & Verification Commands

| Check | Command | Observed Result |
|---|---|---|
| **TypeScript Static Check** | `cmd /c "npx tsc --noEmit"` | **Exit code `0`** (zero TypeScript compilation errors across `src/` & `server/`). |
| **Automated Test Runner** | Inspected `package.json:6-14` | **No `"test"` script exists** (`dev`, `build`, `start`, `preview`, `clean`, `lint`, `sync:resources` only). |
| **Git State Verification** | `git status -s` & `git log -n 3 --oneline` | `main` at `3e991f0`, 8 uncommitted modified files, untracked `public/downloads/N5/` and `public/kanjivg/`. |
| **Build Bundle Verification** | Inspected `dist/assets/index-guh2uhf6.js` (`2026-11-28 09:20:35`) | Confirmed `dist/` includes uncommitted UI strings (`"Extra 3-Box"`, `"Writing & Kana"`, `"Playing Pronunciation"`), matching `wrangler.toml` Cloudflare Pages deploy target. |
| **Secret Exposure Check** | Inspected `.env` variable names & `dist/` bundle | Live `.env` secrets redacted as `[REDACTED]`; `GEMINI_API_KEY` and `CASHFREE_SECRET_KEY` are not bundled into `dist/`. (`VITE_CASHFREE_APP_ID` / `VITE_CASHFREE_MODE` exist in `.env:18-19` with `VITE_` prefix, currently tree-shaken because `src/` does not read them.) |

---

## 5. Cross-Reference Index

- **Detailed Bug Register (All 60 Tracked IDs, 7 Fields Each):** `FUJI_BUG_REGISTER.md`
- **Payment Audit:** `FUJI_PAYMENT_AUDIT.md` (`PAY-01`–`PAY-14`)
- **Security & RBAC Audit:** `FUJI_SECURITY_AUDIT.md` (`SEC-01`–`SEC-12`)
- **Database & Persistence Audit:** `FUJI_DATABASE_AUDIT.md` (`DB-01`–`DB-08`)
- **Remediation Roadmap:** `FUJI_FIX_IMPLEMENTATION_PLAN.md`
