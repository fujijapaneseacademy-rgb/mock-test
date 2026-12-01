# Fuji Japanese Academy — Deep-Dive Payment Gateway & Subscription Audit (`FUJI_PAYMENT_AUDIT.md`)

**Audit Date:** 2026-11-30  
**Repository:** `c:\Users\CSC\Downloads\fuji-japanese-academy` (Branch: `main` / `mobile_figma_ui_ux` @ `3e991f0`, plus 8 uncommitted modified files)  
**Target Deployment:** `https://fuji-academy-app.pages.dev/` (Cloudflare Pages via `wrangler.toml`)  
**Baseline Reference:** `Fuji_App_Audit_Report_2026-11-30.md` (§4, `PAY-01`–`PAY-13`) & `FUJI_RESEARCH_AUDIT.md` (`2026-11-25`)  
**Overall Payment Readiness Verdict:** **CRITICAL FAILURE (DO NOT COLLECT LIVE PAYMENTS).** The Cashfree integration is non-functional on the deployed Cloudflare Pages runtime (all `/api/cashfree/*` routes return `404`) and critically insecure/simulated on both the Express server and React client, allowing any user to unlock Pro or Lifetime membership for free with `"Payment Successfully Verified!"`.

> **Credential Safety Notice:** All environment variable values inspected during this audit are **REDACTED** (`[REDACTED]`). No live payment credentials were exposed, modified, or used to call live Cashfree endpoints.

---

## 1. Architecture & Runtime Reality Check

The codebase contains three backend entrypoints (`server.ts`, `functions/api/[[path]].ts`, `netlify/functions/api.ts`) and one frontend checkout modal (`src/components/CashfreeModal.tsx`), which are **severely out of parity** with one another and with `.env` configuration.

### 1.1 Runtime Comparison Matrix

| Component / Runtime | File & Lines | Cashfree Routes Present? | Cashfree SDK / API Calls | Current Behaviour |
|---|---|---|---|---|
| **Cloudflare Pages Functions (Active Deploy via `wrangler.toml`)** | `functions/api/[[path]].ts:39-352` | **NO** | None | Handles only `/health`, `/cloud/status`, `/auth/google`, `/cloud/load`, `/cloud/sync`, `/tts` (stub), and `GET /intelligence/*`. Any request to `/api/cashfree/create-order`, `/api/cashfree/verify`, or `/api/cashfree/webhook` hits line `351` and returns **HTTP `404`** (`Unknown API route`). |
| **Netlify Serverless Function** | `netlify/functions/api.ts:70-268` | **NO** | None | Handles only `/health`, `/cloud/*`, `/auth/google`, `/tts` (stub). Any `/api/cashfree/*` request hits line `267` and returns **HTTP `404`**. |
| **Express 4 Server (Local / Node / Cloud Run)** | `server.ts:851-975` | `POST /api/cashfree/create-order`, `POST /api/cashfree/verify` (**No webhook or refund routes**) | `fetch` to Cashfree PG `/orders` (`x-api-version: 2023-08-01`) **only** when both `appId` and `secretKey` are truthy | Because `CASHFREE_SECRET_KEY=""` in `.env:16`, `appId && secretKey` evaluates `false`. Express silently enters **simulation mode** and returns `verified: true` even though `CASHFREE_ENV="production"`. Even with keys set, omitting `orderId` in `/verify` (`line 937`) still falls through to `{ verified: true }`. |
| **Frontend Checkout Modal** | `src/components/CashfreeModal.tsx:1-365`, `package.json`, `index.html` | Calls `/api/cashfree/create-order` & `/api/cashfree/verify` | **Zero Cashfree JS v3 SDK** (`@cashfreepayments/cashfree-js` absent from `package.json:15-29`; `sdk.cashfree.com/js/v3/cashfree.js` absent from `index.html:1-29`) | Renders fake UPI/Card/NetBanking UI (`lines 265-333`), waits `1500ms`, hardcodes `paymentStatus: 'SUCCESS'` (`line 98`), ignores `orderRes.ok` / `verifyRes.ok` / `verifyData.verified`, and upgrades the user inside both the `setTimeout` callback (`line 105`), the `catch` block (`line 112`), and `handleCustomLinkRedirect` (`line 118`). |

### 1.2 Environment & Secret Configuration Audit (`.env`, `.env.example`, `wrangler.toml`)

| File & Line | Key Name | Redacted State | Mode / Exposure | Audit Finding |
|---|---|---|---|---|
| `.env:15` | `CASHFREE_APP_ID` | Set (34 chars, `[REDACTED]`) | Server-only | Present. |
| `.env:16` | `CASHFREE_SECRET_KEY` | `""` (**empty, 0 chars**) | Server-only | **Missing.** Forces Express into simulation mode and blocks all real Cashfree API & webhook verification. |
| `.env:17` | `CASHFREE_ENV` | `"production"` (10 chars) | Server-only | **Dangerous mismatch:** Production mode enabled while `CASHFREE_SECRET_KEY` is empty, yet `server.ts` does not fail closed. |
| `.env:18` | `VITE_CASHFREE_APP_ID` | Set (34 chars, `[REDACTED]`) | **Client-exposed (`VITE_*`)** | Unused anywhere in `src/`, but read as a fallback by `server.ts:37,863,934`. Any `import.meta.env.VITE_CASHFREE_APP_ID` usage in `src/` would bundle the App ID into `dist/`. |
| `.env:19` | `VITE_CASHFREE_MODE` | `"production"` (10 chars) | **Client-exposed (`VITE_*`)** | Unused in `src/`, read as fallback by `server.ts:46,853`. Undocumented in `.env.example`. |
| `.env.example:31-35` | `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV` | Empty / `"sandbox"` | Template | Documents `CASHFREE_*` only; omits `VITE_CASHFREE_*` and `CASHFREE_WEBHOOK_SECRET` (if separate). |
| `wrangler.toml:1-12` | Cloudflare Pages config | Only `DB` (`fuji-academy-db`) and `KV` bindings | N/A | Declares no Cashfree bindings/vars (and `functions/api/[[path]].ts` `Env` interface L11-25 has no Cashfree secret types). |

### 1.3 Verification of `FUJI_RESEARCH_AUDIT.md:36` Claim

At `FUJI_RESEARCH_AUDIT.md:36` (dated `2026-11-25`), the repository's prior internal audit claimed:

> `| **Subscription & Payments** | 14-day free trial calculation + Cashfree PG (/api/cashfree/create-order, /api/cashfree/verify) with sandbox/simulation fallback | src/components/CashfreeModal.tsx, src/utils/currency.ts, src/utils/securityStorage.ts, server.ts | **Working (Sandbox/Live)** |`

**Verification Result:** **FALSE / MISLEADING.**
1. The deployed target (`fuji-academy-app.pages.dev` via `wrangler.toml` + `functions/api/[[path]].ts`) returns `404` for all `/api/cashfree/*` endpoints.
2. `.env:16` has `CASHFREE_SECRET_KEY=""`, so even Express (`server.ts`) has never executed live Cashfree verification in this environment (`GET /api/health` at `server.ts:44` evaluates `cashfreeConfigured: false`).
3. `CashfreeModal.tsx` has never integrated the Cashfree JS v3 SDK and unconditionally grants Pro access even on `404` or network failure.

---

## 2. Response to User Comment #2 (Cashfree API Key & Gateway Fix)

> **User Comment #2 (`ORIGINAL_REQUEST.md:46`):** *"Cashfree Payment Modal ('Payment Successfully Verified!'): 'the paymenst gate way i want fix that also u can use cashfree api key which is already given'"*

### 2.1 What Is Already Present vs. What Is Missing

1. **Already Present:**
   - `CASHFREE_APP_ID` (`.env:15`, 34 chars `[REDACTED]`) and `VITE_CASHFREE_APP_ID` (`.env:18`, 34 chars `[REDACTED]`) are populated in the local `.env`.
   - `CASHFREE_ENV="production"` (`.env:17`) and `VITE_CASHFREE_MODE="production"` (`.env:19`) are set.
   - Multi-currency plan display helper (`src/utils/currency.ts:12-48`, supporting `INR`, `AED`, `USD`, `EUR`, `GBP`) and Express scaffold (`server.ts:851-975`) exist.
2. **Critically Missing:**
   - **`CASHFREE_SECRET_KEY` is empty (`""`) in `.env:16`.** Cashfree's Payment Gateway API requires **both** `x-client-id` (`CASHFREE_APP_ID`) and `x-client-secret` (`CASHFREE_SECRET_KEY`) for server-to-server order creation/verification and HMAC-SHA256 webhook signature validation. Having only the App ID cannot authenticate to Cashfree.
   - **Cloudflare Pages production runtime has zero Cashfree support:** `functions/api/[[path]].ts` has no `/api/cashfree/create-order`, `/api/cashfree/verify`, or `/api/cashfree/webhook` handlers, and Cloudflare Pages Secrets (dashboard / `wrangler pages secret`) have no Cashfree secret bindings referenced in `Env` (`functions/api/[[path]].ts:11-25`).
   - **Cashfree JS v3 Checkout SDK is completely absent:** Neither `@cashfreepayments/cashfree-js` (`package.json`) nor `<script src="https://sdk.cashfree.com/js/v3/cashfree.js">` (`index.html`) is present.

### 2.2 Why Supplying `CASHFREE_SECRET_KEY` Alone Is Still Unsafe

Even if `CASHFREE_SECRET_KEY` is populated in `.env` and Cloudflare Pages Secrets, the application **will still remain broken and exploitable** until all of the following structural defects are fixed:
1. **Frontend never opens Cashfree Checkout (`CashfreeModal.tsx:72-120`):** Clicking "Pay via Cashfree" ignores `orderData.paymentSessionId`, waits 1.5s, sends `paymentStatus: 'SUCCESS'`, ignores the verification response, and upgrades the user even on `404`/`500` (`catch` block) or custom link click (`handleCustomLinkRedirect`).
2. **`orderId` omission bypasses Cashfree even with live keys (`server.ts:937`):** `if (appId && secretKey && orderId)` falls through to lines `967-974` (`verified: true`) whenever `orderId` is omitted or `""`.
3. **Price tampering (`server.ts:878`):** `POST /api/cashfree/create-order` trusts `req.body.amount` from the browser, allowing a user to pay `₹1` for a `₹7,999` Lifetime plan.
4. **No webhooks, no order-to-user binding, no DB persistence:** Closed tabs/async UPI payments fail to reconcile, any `PAID` `orderId` can be replayed across users, and refunds never revoke access.
5. **Client-side subscription & tier bypasses (`securityStorage.ts`, `/api/cloud/sync`, `?tier=premium`):** Anyone can edit `localStorage` (`isSubscribed: true`), sync it via `/api/cloud/sync`, or request `?tier=premium` directly.

---

## 3. End-to-End Payment Lifecycle Audit

### 3.1 Order Creation (`POST /api/cashfree/create-order`)
- **Express (`server.ts:860-930`):**
  - **No authentication:** Unauthenticated visitors can generate orders.
  - **Client-controlled price (`line 861, 878`):** `order_amount: Number(amount) || 2999` accepts arbitrary amounts/currencies from `req.body`. Server never consults an authoritative plan catalog (`currency.ts` lives only in `src/utils/`).
  - **Collision-prone IDs & dummy customer data (`lines 862, 880-884`):** `orderId = FUJI_${Date.now()}_${Math.floor(Math.random() * 1000)}`, `customer_id: CUST_${Date.now()}`, hardcoded dummy phone `'9876543210'`.
  - **Missing `order_meta` (`lines 876-886`):** Does not configure `order_meta.return_url` (for redirect back with `?order_id={order_id}`) or `order_meta.notify_url` (webhook endpoint).
  - **Silent simulation fallback (`lines 915-929`):** Returns HTTP `200` with `success: true` and a fake `sandbox.cashfree.com` link when `CASHFREE_SECRET_KEY` is missing, even when `CASHFREE_ENV === 'production'`.
  - **Raw provider error leakage (`line 894`):** Returns `details: cfData` verbatim to the client.
- **Cloudflare Pages & Netlify (`functions/api/[[path]].ts:351`, `netlify/functions/api.ts:267`):** Route does not exist; returns `404`.

### 3.2 Checkout UI & Cashfree SDK Integration (`src/components/CashfreeModal.tsx`)
- **No SDK (`package.json`, `index.html`):** Neither `@cashfreepayments/cashfree-js` nor the CDN v3 script is installed/loaded.
- **Fake payment UI (`lines 26, 265-333`):** Collects `upiId` (`student@okhdfcbank`) and displays static card `•••• •••• •••• 4242` / `12/28` with `"Card tokenized with Cashfree SecureVault PCI-DSS"` (`line 324`) and `"256-bit TLS Encrypted"` (`line 135`)—none of these fields are sent to any API or Cashfree SDK.
- **Unconditional upgrade (`lines 72-120`):**
  - Never checks `orderRes.ok` or `orderData.paymentSessionId`.
  - Inside `setTimeout(..., 1500)` (`lines 92-106`), posts `{ orderId: orderData.orderId, paymentStatus: 'SUCCESS' }`, discards `await verifyRes.json()`, sets `setPaymentSuccess(true)` (`"Payment Successfully Verified!"`, `line 178`), and calls `onUpdateSubscription(selectedPlan, customLink)`.
  - If `verifyRes.json()` rejects inside `setTimeout`, the outer `try/catch` (`lines 75-113`) does **not** catch it, leaving `isProcessing === true` indefinitely as an unhandled promise rejection (`PAY-14`).
  - If `fetch('/api/cashfree/create-order')` or `orderRes.json()` throws, the `catch` block (`lines 107-113`) explicitly upgrades the user (`setPaymentSuccess(true); onUpdateSubscription(...)`).
  - `handleCustomLinkRedirect` (`lines 116-120`) calls `onUpdateSubscription(selectedPlan, customLink)` *before* `window.open(customLink, ...)` and does not validate the URL scheme (`javascript:` / arbitrary origin).

### 3.3 Payment Verification (`POST /api/cashfree/verify`)
- **Critical `orderId` omission bypass (`server.ts:937`):**
  ```ts
  if (appId && secretKey && orderId) { ... }
  return res.json({ success: true, orderId, verified: true, ... });
  ```
  Even if `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY` are configured in production, sending `POST /api/cashfree/verify` with `{ "paymentStatus": "SUCCESS" }` (no `orderId` or `orderId: ""`) bypasses the Cashfree check completely and returns `verified: true`!
- **Missing amount, currency, user & replay checks (`server.ts:948-960`):**
  - Checks only `cfData.order_status === 'PAID'` against `GET /orders/{order_id}`.
  - Does not verify `cfData.order_amount` matches the expected price of the purchased plan, nor `cfData.order_currency`.
  - Does not bind the order to an authenticated `userId` (allowing horizontal order theft/IDOR) or mark the order as redeemed/fulfilled (allowing replay to extend expiry indefinitely).
  - Should also cross-verify payments via `GET /orders/{order_id}/payments` (`payment_status === 'SUCCESS'`).
- **Missing on Cloudflare Pages & Netlify:** Returns `404`.

### 3.4 Cashfree Webhooks (`POST /api/cashfree/webhook`)
- **Completely absent:** Repo-wide search for `webhook`, `x-webhook-signature`, and `x-webhook-timestamp` yields **0 matches**.
- **Raw body missing in Express (`server.ts:22`):** `app.use(express.json({ limit: '10mb' }))` discards the raw byte buffer. Cashfree webhook verification computes `Base64(HMAC-SHA256(x-webhook-timestamp + rawBody, clientSecret))` over the **exact raw request body**, so `verify: (req, _res, buf) => { req.rawBody = buf; }` (or `express.raw()` on the webhook route) is mandatory.
- **No event handling or idempotency:** Neither Express nor Cloudflare Pages handles `PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_FAILED_WEBHOOK`, `PAYMENT_USER_DROPPED_WEBHOOK`, `REFUND_STATUS_WEBHOOK`, or dispute/chargeback webhooks, nor deduplicates by `idempotency_key` / event ID.

### 3.5 Subscription Activation, Plan Durations, Expiry & Feature Gating
- **Hardcoded 365-day expiry for ALL plans (`src/App.tsx:590-598`, `server.ts:955, 972`):**
  - `handleUpdateSubscription` (`App.tsx:596`) sets `subscriptionExpiryDate: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()` for `'monthly'`, `'annual'`, and `'lifetime'` alike.
  - `monthly` should be ~30 days / 1 calendar month (or recurring Cashfree Subscription); `annual` 365 days / 1 year; `lifetime` permanent (`null` expiry).
- **Expiry never checked (`src/utils/securityStorage.ts:96-111`):**
  - `getTrialStatus(profile)` returns `{ isExpired: false, daysRemaining: 365, isPro: true }` whenever `profile.isSubscribed === true`, completely ignoring `profile.subscriptionExpiryDate` even if it is in the past.
  - `DashboardView.tsx:252-256` hardcodes `"Lifetime"` text for every `trial.isPro` user regardless of whether they bought Monthly, Annual, or Lifetime.
- **Client-only storage & trial reset (`securityStorage.ts:85-86, 133-174`):**
  - `isSubscribed`, `subscriptionPlan`, `subscriptionExpiryDate`, and `trialStartDate` live in `localStorage` (`fuji_encrypted_profile`), protected only by a reversible 5-bit XOR cipher (`& 0x1f`) that also accepts plaintext JSON (`lines 31-32`). Clearing browser storage resets the 14-day free trial (`trialStartDate = now`).
  - `/api/cloud/sync` (`server.ts:1408-1462`, `functions/api/[[path]].ts:182-232`) trusts and saves the entire client `payload.profile` verbatim, allowing forged `isSubscribed: true` to be persisted to D1/KV.
- **Zero feature gating on trial expiry & server tier spoofing:**
  - When `trial.isExpired === true`, `MockExamView`, `SRSFlashcardView`, `MockExamGeneratorView`, `DiagnosticReportView`, `SpeakingAndDrillsHub`, and `/api/ai/*` continue to work with zero restriction.
  - `GET /api/intelligence/student/entitled-questions?tier=premium` (`server/routes/intelligenceRoutes.ts:285-292`, `functions/api/[[path]].ts:295-305`) and `POST /api/intelligence/exam-to-learning` (`intelligenceRoutes.ts:328-332`) trust client-supplied `tier` instead of resolving entitlements from an authenticated user's DB subscription.

### 3.6 Refunds, Disputes, Chargebacks & Cancellations
- **Zero implementation:** No refund API (`POST /pg/orders/{order_id}/refunds`), no admin UI action, no webhook-driven revocation on `REFUND_STATUS_WEBHOOK` or chargeback/dispute events, and no user cancellation or access-through-period-end policy exists.

### 3.7 Financial Audit Trail & Reconciliation
- **No payment database tables:** Neither `cloudflare/d1_intelligence_migration.sql` (31 tables) nor `supabase/migrations/001_fuji_intelligence_engine.sql` (30 tables) defines `payment_orders`, `payment_transactions`, `user_subscriptions`, `payment_webhook_events`, or `payment_refunds`.
- **No audit logs or reconciliation job:** Neither `/api/cashfree/create-order` nor `/api/cashfree/verify` records an immutable ledger entry or audit log (`research_audit_logs` / `payment_audit_logs`), and there is no scheduled job to reconcile `CREATED`/`ACTIVE` orders whose browser redirect was closed or webhook was missed.

---

## 4. Detailed Payment Issue Register (`PAY-01` – `PAY-14`)

| ID | Priority | Title | Affected File(s) & Line(s) | Cross-Ref |
|---|---|---|---|---|
| `PAY-01` | **P0** | Unconditional Client-Side Payment Bypass, Catch-Block Upgrade & Pre-Payment Custom Link | `src/components/CashfreeModal.tsx:72-120` | `SEC-04` |
| `PAY-02` | **P0** | Missing `/api/cashfree/*` Endpoints on Production Cloudflare Pages & Netlify Runtimes | `functions/api/[[path]].ts:39-352`, `netlify/functions/api.ts:70-268`, `wrangler.toml:1-12` | `SEC-01` |
| `PAY-03` | **P0** | Empty `CASHFREE_SECRET_KEY` & Silent Production-to-Simulation Fallback | `.env:15-19`, `server.ts:866, 914-929, 937, 967-974` | `SEC-11` |
| `PAY-04` | **P0** | Critical `/api/cashfree/verify` Bypass When `orderId` Is Omitted or Empty | `server.ts:937-974` | `SEC-01` |
| `PAY-05` | **P0** | Client-Controlled Order Amount & Currency (Price Tampering) | `server.ts:861, 878`, `src/components/CashfreeModal.tsx:80-85`, `src/utils/currency.ts:12-81` | `SEC-02` |
| `PAY-06` | **P0** | No Order-to-User Binding, Amount/Currency Verification, or Replay/Idempotency Checks | `server.ts:860-975` | `DB-01`, `SEC-02` |
| `PAY-07` | **P0** | Complete Absence of Cashfree Webhooks, Raw Body Capture & HMAC Verification | `server.ts:22, 851-975`, `functions/api/[[path]].ts:1-352` | `DB-02`, `SEC-01` |
| `PAY-08` | **P0** | Client-Side Subscription Forgery (`localStorage`/XOR), Cloud Sync Overwrite & Server `?tier=` Spoofing | `src/utils/securityStorage.ts:3-46, 133-174`, `server.ts:1408-1462`, `functions/api/[[path]].ts:182-232, 295-305`, `server/routes/intelligenceRoutes.ts:285-292, 328-332`, `src/App.tsx:143-212` | `SEC-02`, `SEC-04`, `SEC-05`, `DB-01` |
| `PAY-09` | **P1** | No Real Cashfree JS v3 SDK Checkout Flow or Return URL Verification | `package.json:15-29`, `index.html:1-29`, `src/components/CashfreeModal.tsx:25-120, 265-333`, `server.ts:876-886` | — |
| `PAY-10` | **P1** | Broken Plan Duration (`+365d` for All Plans), Ignored Expiry & Hardcoded `"Lifetime"` Label | `src/App.tsx:590-598`, `server.ts:955, 972`, `src/utils/securityStorage.ts:96-111`, `src/components/DashboardView.tsx:252-256` | — |
| `PAY-11` | **P1** | Zero Feature Gating When 14-Day Trial Expires & Local Trial Reset | `src/utils/securityStorage.ts:85-86, 96-128`, `src/App.tsx`, `src/components/MockExamView.tsx`, `src/components/SRSFlashcardView.tsx`, `server.ts` | `SEC-04` |
| `PAY-12` | **P1** | Missing Refunds, Disputes/Chargebacks, Cancellations & Financial Ledger/Reconciliation | `cloudflare/d1_intelligence_migration.sql`, `supabase/migrations/001_fuji_intelligence_engine.sql`, `server.ts`, `src/components/AdminPortalView.tsx` | `DB-01`, `DB-02`, `DB-04` |
| `PAY-13` | **P2** | `VITE_CASHFREE_APP_ID` / `VITE_CASHFREE_MODE` Exposure Risk & `.env.example` Mismatch | `.env:15-19`, `.env.example:31-35`, `server.ts:37, 45-46, 853, 863, 934` | `SEC-11` |
| `PAY-14` | **P2** | Unhandled Async Rejection in `setTimeout` & Stale `paymentSuccess` State on Modal Reopen | `src/components/CashfreeModal.tsx:29-32, 92-106, 173-192` | — |

---

### `PAY-01` — Unconditional Client-Side Payment Bypass, Catch-Block Upgrade & Pre-Payment Custom Link
- **Priority:** `P0` (Critical payment bypass)
- **Affected File(s) & Line(s):** `src/components/CashfreeModal.tsx:72-120` (`handleSimulatePayment`, `handleCustomLinkRedirect`)
- **Current Behaviour:** `handleSimulatePayment` does not check `orderRes.ok` or `orderData.paymentSessionId`; after `1500ms` it sends hardcoded `paymentStatus: 'SUCCESS'` to `/api/cashfree/verify`, ignores `verifyRes.ok` and `verifyData.verified`, sets `setPaymentSuccess(true)` (`"Payment Successfully Verified!"`), and calls `onUpdateSubscription(selectedPlan, customLink)`. When `create-order` throws or fails to parse JSON, the `catch` block (`lines 107-113`) also sets `setPaymentSuccess(true)` and calls `onUpdateSubscription`. Separately, `handleCustomLinkRedirect` (`lines 116-120`) calls `onUpdateSubscription(selectedPlan, customLink)` *before* opening `customLink`.
- **Expected Behaviour:** Checkout must only report success and refresh entitlements when the server returns a verified `PAID` status backed by Cashfree API/webhook confirmation. Network errors, HTTP `4xx/5xx` responses, and `customLink` redirects must never grant subscription access.
- **Business Impact:** 100% revenue bypass in production (`https://fuji-academy-app.pages.dev/`): every visitor clicking "Pay via Cashfree" (even when the backend returns `404` or is offline) immediately receives Pro/Lifetime access and sees `"Payment Successfully Verified!"`.
- **Proposed Fix:** Remove the `setTimeout` simulation, remove `onUpdateSubscription` from the `catch` block and from `handleCustomLinkRedirect`, remove `paymentSuccess=true` fallback, inspect `orderRes.ok` and `verifyRes.ok && verifyData.verified === true`, and re-fetch authoritative `/api/billing/status` from the server.
- **Test Case:** Mock `POST /api/cashfree/create-order` returning HTTP `404` or `500` (and separately `POST /api/cashfree/verify` returning `{ verified: false, status: 'FAILED' }`); click Pay in `CashfreeModal`. Assert `"Payment Successfully Verified!"` is **not** rendered, an error message is shown, and `onUpdateSubscription` is **never** called. Click "Open Link ↗" on a custom link; assert `onUpdateSubscription` is **not** called.

---

### `PAY-02` — Missing `/api/cashfree/*` Endpoints on Production Cloudflare Pages & Netlify Runtimes
- **Priority:** `P0` (Critical payment unavailability)
- **Affected File(s) & Line(s):** `functions/api/[[path]].ts:39-352` (`onRequest`), `netlify/functions/api.ts:70-268` (`handler`), `wrangler.toml:1-12`
- **Current Behaviour:** `wrangler.toml` deploys the app to Cloudflare Pages (`fuji-academy-app.pages.dev`) with API routing handled by `functions/api/[[path]].ts`. Neither `functions/api/[[path]].ts` nor `netlify/functions/api.ts` implements `/api/cashfree/create-order`, `/api/cashfree/verify`, `/api/cashfree/webhook`, or `/api/billing/status`—every request falls through to `404 Unknown API route`.
- **Expected Behaviour:** The active production serverless runtime (`functions/api/[[path]].ts`, plus shared payment service for Express/Netlify parity) must implement all Cashfree order, verification, webhook, and billing-status endpoints using WebCrypto/standard `fetch` and D1 bindings (`env.DB`), with `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, and `CASHFREE_ENV` configured in Cloudflare Pages Secrets/Environment.
- **Business Impact:** Real Cashfree payments are completely unreachable on the live `pages.dev` deployment.
- **Proposed Fix:** Extract a runtime-agnostic Cashfree service (`shared/cashfree.ts` using `fetch` + WebCrypto `crypto.subtle`) and wire `/api/cashfree/create-order`, `/api/cashfree/verify`, `/api/cashfree/webhook`, and `/api/billing/status` into `functions/api/[[path]].ts` (and `netlify/functions/api.ts` + `server.ts`), binding `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, and `CASHFREE_ENV` in `Env`.
- **Test Case:** Run `wrangler pages dev` (or unit-test `onRequest` in `functions/api/[[path]].ts`) with `POST /api/cashfree/create-order`, `POST /api/cashfree/verify`, and `POST /api/cashfree/webhook`; assert responses are `200`/`400`/`401` rather than `404 Unknown API route`.

---

### `PAY-03` — Empty `CASHFREE_SECRET_KEY` & Silent Production-to-Simulation Fallback
- **Priority:** `P0` (Critical payment bypass / misconfiguration)
- **Affected File(s) & Line(s):** `.env:15-19`, `server.ts:866, 914-929, 937, 967-974`
- **Current Behaviour:** `.env` sets `CASHFREE_ENV="production"` and `CASHFREE_APP_ID=[REDACTED]`, while `CASHFREE_SECRET_KEY=""` is empty. In `server.ts:866` and `server.ts:937`, missing `secretKey` causes Express to bypass Cashfree API calls and return HTTP `200` `{ success: true, verified: true, message: "... (Simulation)" }`.
- **Expected Behaviour:** When `CASHFREE_ENV === 'production'`, missing `CASHFREE_APP_ID` or `CASHFREE_SECRET_KEY` must **fail closed** (return HTTP `503 Service Unavailable`, never simulate success). Even in `sandbox`, `/verify` must never auto-approve unverified payments; sandbox mode should call `https://sandbox.cashfree.com/pg` with sandbox credentials.
- **Business Impact:** A single missing or misnamed environment secret in production silently converts the live billing API into an unauthenticated free-upgrade endpoint.
- **Proposed Fix:** Populate `CASHFREE_SECRET_KEY` in the server secret manager (Cloudflare Pages Secrets / `.env` outside Git), remove the simulation auto-verify fallback in `server.ts`, and reject requests with `503` whenever credentials are absent in non-test environments.
- **Test Case:** Start the server/handler with `CASHFREE_ENV="production"` and `CASHFREE_SECRET_KEY=""`; call `POST /api/cashfree/create-order` and `POST /api/cashfree/verify`. Assert HTTP `503` and `verified: false` (never `200` simulation success).

---

### `PAY-04` — Critical `/api/cashfree/verify` Bypass When `orderId` Is Omitted or Empty
- **Priority:** `P0` (Critical payment verification bypass)
- **Affected File(s) & Line(s):** `server.ts:937-974`
- **Current Behaviour:** Line `937` checks `if (appId && secretKey && orderId)`. If an attacker sends `POST /api/cashfree/verify` with `{ "paymentStatus": "SUCCESS" }` (omitting `orderId` or passing `""`), the `if` condition is `false` **even when live production credentials are configured**, falling directly through to lines `967-974` and returning `{ success: true, verified: true }`.
- **Expected Behaviour:** Require authenticated session + non-empty `orderId` (return HTTP `400` if missing/malformed) *before* credential checks, and remove the fallthrough `verified: true` block entirely.
- **Business Impact:** Even after configuring production Cashfree API keys, any attacker can obtain `{ verified: true }` in one HTTP request by omitting `orderId`.
- **Proposed Fix:** Validate `orderId` strictly at the top of `/api/cashfree/verify` (`if (typeof orderId !== 'string' || !/^FUJI_[A-Za-z0-9_-]+$/.test(orderId)) return 400`), require authenticated caller matching `order.user_id`, and delete lines `967-974`.
- **Test Case:** Configure valid `CASHFREE_APP_ID` and `CASHFREE_SECRET_KEY`, send `POST /api/cashfree/verify` with `{ "paymentStatus": "SUCCESS" }` (and `{ "orderId": "" }`). Assert HTTP `400`/`401` and `verified !== true`.

---

### `PAY-05` — Client-Controlled Order Amount & Currency (Price Tampering)
- **Priority:** `P0` (Critical price manipulation)
- **Affected File(s) & Line(s):** `server.ts:861, 878`, `src/components/CashfreeModal.tsx:80-85`, `src/utils/currency.ts:12-81`
- **Current Behaviour:** `CashfreeModal.tsx:82` sends `amount` in the request body; `server.ts:861, 878` passes `order_amount: Number(amount) || 2999` and `order_currency: currency` directly to Cashfree without checking plan prices on the server.
- **Expected Behaviour:** Move the authoritative plan catalog (`monthly`, `annual`, `lifetime` across allowed currencies `INR`, `AED`, `USD`, `EUR`, `GBP`) to a shared server-validated config/DB `plans` table. The frontend sends only `{ planId, currency }`; the server computes `order_amount` and `order_currency` and ignores any client-supplied `amount`.
- **Business Impact:** An attacker can intercept `POST /api/cashfree/create-order` with `{ planId: "lifetime", amount: 1, currency: "INR" }`, pay ₹1 via Cashfree, pass `order_status === 'PAID'`, and unlock a ₹7,999 Lifetime plan.
- **Proposed Fix:** Define `PLAN_CATALOG` server-side (`shared/plans.ts`), validate `planId` and `currency` against strict allowlists (`400` otherwise), derive `expectedAmount` on the server, persist `(order_id, user_id, plan_id, expected_amount, currency)` in D1 `payment_orders`, and ignore `req.body.amount`.
- **Test Case:** Send `POST /api/cashfree/create-order` with `{ planId: "lifetime", amount: 1, currency: "INR" }`. Assert the Cashfree API payload (and persisted `payment_orders.expected_amount`) equals `7999`, not `1`.

---

### `PAY-06` — No Order-to-User Binding, Amount/Currency Verification, or Replay/Idempotency Checks
- **Priority:** `P0` (Critical authorization & verification integrity)
- **Affected File(s) & Line(s):** `server.ts:860-975`
- **Current Behaviour:** `/create-order` generates a random `CUST_${Date.now()}` customer ID without authentication and stores nothing in any database. `/verify` checks only `cfData.order_status === 'PAID'` (`line 948`), ignoring `cfData.order_amount`, `cfData.order_currency`, caller identity, and whether `orderId` has already been redeemed. Also uses `Math.random() * 1000` (`line 862`), risking order ID collisions.
- **Expected Behaviour:** Require authenticated session (`userId`); store `payment_orders` (`order_id` PK using `crypto.randomUUID()`, `user_id`, `plan_id`, `expected_amount`, `expected_currency`, `status`); in `/verify`, enforce `order.user_id === session.userId`, check Cashfree `GET /pg/orders/{order_id}` AND `GET /pg/orders/{order_id}/payments` for `PAID`/`SUCCESS`, verify `Number(cfData.order_amount) === order.expected_amount` and `cfData.order_currency === order.expected_currency`, and atomically transition `status` from `CREATED/ACTIVE` to `PAID` so re-verification is idempotent without re-extending expiry.
- **Business Impact:** Any user can steal/replay a single `PAID` `orderId` across multiple accounts, continuously extend their subscription expiry by re-calling `/verify`, or redeem a lower-amount order for a higher-tier plan.
- **Proposed Fix:** Persist orders and transactions in D1 (`payment_orders`, `payment_transactions` with `UNIQUE(cf_payment_id)`), enforce ownership and exact amount/currency match, and use conditional atomic SQL updates (`WHERE order_id = ? AND status != 'PAID'`) or DB transactions for entitlement activation.
- **Test Case:** (1) User B calls `/api/cashfree/verify` with User A's `PAID` `orderId` → assert HTTP `403`. (2) Mock Cashfree returning `order_amount: 499` for an order stored as `7999` → assert `409` / `verified: false`. (3) Call `/verify` twice for the same `PAID` order → assert second call returns `alreadyActivated: true` without extending `current_period_end`.

---

### `PAY-07` — Complete Absence of Cashfree Webhooks, Raw Body Capture & HMAC Verification
- **Priority:** `P0` (Critical reliability & security gap)
- **Affected File(s) & Line(s):** `server.ts:22, 851-975`, `functions/api/[[path]].ts:1-352`
- **Current Behaviour:** Zero webhook routes exist anywhere in the codebase (`webhook`, `x-webhook-signature`, `x-webhook-timestamp` return 0 matches). `server.ts:22` registers `express.json()` globally without capturing `rawBody`. `/create-order` omits `order_meta.notify_url`.
- **Expected Behaviour:** Implement `POST /api/cashfree/webhook` in Cloudflare Pages (`functions/api/[[path]].ts`) and Express (`server.ts`, preserving `rawBody`), verify `x-webhook-signature` = `Base64(HMAC-SHA256(x-webhook-timestamp + rawBody, CASHFREE_SECRET_KEY))` using constant-time comparison, enforce timestamp freshness (e.g., ±5 min), deduplicate via unique `(idempotency_key)` / `(event_type, cf_payment_id)` in `payment_webhook_events`, and handle `PAYMENT_SUCCESS_WEBHOOK`, `PAYMENT_FAILED_WEBHOOK`, `PAYMENT_USER_DROPPED_WEBHOOK`, `REFUND_STATUS_WEBHOOK`, and dispute/chargeback events.
- **Business Impact:** Users who close the browser tab after UPI/NetBanking approval lose their payment without subscription activation; refunds and chargebacks never revoke access; unverified webhook endpoints (if naively added later) could be forged.
- **Proposed Fix:** Capture raw UTF-8 body before JSON parsing (`request.text()` on Cloudflare Workers; `express.json({ verify: ... })` on Express), verify Cashfree's HMAC-SHA256 signature via WebCrypto `crypto.subtle` / Node `crypto.timingSafeEqual`, log every event to `payment_webhook_events`, and pass `order_meta.notify_url` on order creation.
- **Test Case:** (1) Send `POST /api/cashfree/webhook` with invalid `x-webhook-signature` or altered body byte → assert HTTP `401` and no DB state change. (2) Send valid signed `PAYMENT_SUCCESS_WEBHOOK` twice → first activates `user_subscriptions`, second returns `200` idempotently without extending period. (3) Send valid `REFUND_STATUS_WEBHOOK` (`SUCCESS`) → revokes/updates subscription status to `refunded`.

---

### `PAY-08` — Client-Side Subscription Forgery (`localStorage`/XOR), Cloud Sync Overwrite & Server `?tier=` Spoofing
- **Priority:** `P0` (Critical entitlement bypass)
- **Affected File(s) & Line(s):** `src/utils/securityStorage.ts:3-46, 133-174`, `server.ts:1408-1462`, `functions/api/[[path]].ts:182-232, 295-305`, `server/routes/intelligenceRoutes.ts:285-292, 328-332`, `src/App.tsx:143-212`
- **Current Behaviour:** `profile.isSubscribed` and `profile.subscriptionPlan` are stored in `localStorage` (`fuji_encrypted_profile`) under a hardcoded 5-bit XOR key (`& 0x1f`) with plaintext JSON fallback (`securityStorage.ts:31-32`). `POST /api/cloud/sync` writes the entire client `payload` into D1 `user_progress` and KV verbatim. `GET /api/intelligence/student/entitled-questions?tier=premium` and `POST /api/intelligence/exam-to-learning` accept `tier` directly from query/body without checking any authenticated user or DB subscription.
- **Expected Behaviour:** Subscription state (`user_subscriptions`) must be strictly server-owned and read via an authenticated `GET /api/billing/status` endpoint. `/api/cloud/sync` must strip/ignore client-supplied `isSubscribed`, `subscriptionPlan`, `subscriptionExpiryDate`, and `trialStartDate`. `/api/intelligence/student/entitled-questions` and `/exam-to-learning` must derive `tier` exclusively from the authenticated caller's server-side subscription record.
- **Business Impact:** Any visitor can grant themselves Lifetime Pro in 5 seconds via DevTools (`localStorage`), persist it to cloud sync, or fetch all paid questions directly via `GET /api/intelligence/student/entitled-questions?tier=premium`.
- **Proposed Fix:** Create `user_subscriptions` in D1, strip subscription/trial fields from `/api/cloud/sync` writes, derive `tier` server-side from verified session + `user_subscriptions` (checking `current_period_end`), and remove `?tier=` trust on server routes.
- **Test Case:** (1) Set `isSubscribed: true, subscriptionPlan: 'lifetime'` in `localStorage` and POST to `/api/cloud/sync`, then query `GET /api/billing/status` → server returns `tier: 'free'`. (2) Unauthenticated request to `GET /api/intelligence/student/entitled-questions?tier=premium` → returns only `free` templates / `401`, zero `premium` questions.

---

### `PAY-09` — No Real Cashfree JS v3 SDK Checkout Flow or Return URL Verification
- **Priority:** `P1` (Major functionality missing)
- **Affected File(s) & Line(s):** `package.json:15-29`, `index.html:1-29`, `src/components/CashfreeModal.tsx:25-120, 265-333`, `server.ts:876-886`, `src/App.tsx`
- **Current Behaviour:** Neither `@cashfreepayments/cashfree-js` nor Cashfree's v3 CDN script is loaded. `CashfreeModal` renders non-functional UPI/Card/NetBanking mock inputs and misleadingly displays `"Card tokenized with Cashfree SecureVault PCI-DSS"` (`line 324`) and `"256-bit TLS Encrypted"` (`line 135`) without using Cashfree's hosted checkout or `paymentSessionId`. `App.tsx` has no handler for Cashfree's `return_url` query parameter (`?order_id=...`).
- **Expected Behaviour:** Load Cashfree JS v3 SDK (`@cashfreepayments/cashfree-js`), initialize `load({ mode })` matching server environment (`sandbox`/`production`), pass `paymentSessionId` from `/api/cashfree/create-order` into `cashfree.checkout({ paymentSessionId, redirectTarget: '_self' | '_modal' })`, set `order_meta.return_url = "${APP_URL}/?payment_return=1&order_id={order_id}"`, and on return call `POST /api/cashfree/verify` to poll/confirm real status (showing pending UI if awaiting webhook). Remove fake card/UPI forms and unsubstantiated PCI/SecureVault claims.
- **Business Impact:** Users cannot complete real UPI, Card, or NetBanking transactions, and the UI makes inaccurate security/PCI-DSS claims.
- **Proposed Fix:** Install `@cashfreepayments/cashfree-js`, replace fake payment-method inputs in `CashfreeModal.tsx` with official `cashfree.checkout({ paymentSessionId })`, add `order_meta.return_url` on the backend, and add a `payment_return` handler in `App.tsx` that verifies `order_id` with `/api/cashfree/verify`.
- **Test Case:** In Cashfree sandbox mode, click Pay → assert `cashfree.checkout` is called with the `paymentSessionId` returned by `/api/cashfree/create-order`, and returning to `/?payment_return=1&order_id=...` triggers `POST /api/cashfree/verify` and updates UI from server status.

---

### `PAY-10` — Broken Plan Duration (`+365d` for All Plans), Ignored Expiry & Hardcoded `"Lifetime"` Label
- **Priority:** `P1` (Major business-logic defect)
- **Affected File(s) & Line(s):** `src/App.tsx:590-598`, `server.ts:955, 972`, `src/utils/securityStorage.ts:96-111`, `src/components/DashboardView.tsx:252-256`
- **Current Behaviour:**
  1. `App.tsx:596` and `server.ts:955, 972` set expiry to `Date.now() + 365 * 24 * 60 * 60 * 1000` for **all** plans (`monthly`, `annual`, `lifetime`).
  2. `getTrialStatus` (`securityStorage.ts:103-111`) returns `{ isExpired: false, daysRemaining: 365, isPro: true }` if `profile.isSubscribed` is truthy, **never checking `profile.subscriptionExpiryDate`**.
  3. `DashboardView.tsx:252-256` renders `"Pro Lifetime"` for every `trial.isPro` user, even Monthly or Annual subscribers.
- **Expected Behaviour:**
  - `monthly`: `current_period_end` = +30 days (or +1 calendar month / Cashfree Subscription billing cycle).
  - `annual`: `current_period_end` = +365 days (or +1 calendar year).
  - `lifetime`: `current_period_end` = `null` (permanent non-expiring entitlement).
  - Both server entitlement resolver and `getTrialStatus()` must compare `subscriptionExpiryDate > now` (unless `plan === 'lifetime'`).
  - `DashboardView.tsx` must display the actual plan label (`Monthly Pro`, `Annual Master`, or `Lifetime Scholar`).
- **Business Impact:** Monthly subscribers receive 12+ months (forever, since expiry is ignored); Lifetime subscribers are mis-assigned a 365-day expiry on the backend; Dashboard misleads users about their plan tier.
- **Proposed Fix:** Compute `current_period_end` by plan on the server, fix `getTrialStatus()` to evaluate `subscriptionExpiryDate`, and render `profile.subscriptionPlan` accurately in `DashboardView.tsx`.
- **Test Case:** Activate `monthly`, `annual`, and `lifetime` plans in tests → verify `current_period_end` is ~30d, ~365d, and `null` respectively; set `subscriptionExpiryDate` to yesterday on a `monthly` user → verify `getTrialStatus(profile).isPro === false` and server returns `tier: 'free'`.

---

### `PAY-11` — Zero Feature Gating When 14-Day Trial Expires & Local Trial Reset
- **Priority:** `P1` (Major monetization & enforcement gap)
- **Affected File(s) & Line(s):** `src/utils/securityStorage.ts:85-86, 96-128`, `src/App.tsx`, `src/components/MockExamView.tsx`, `src/components/SRSFlashcardView.tsx`, `server.ts`
- **Current Behaviour:** `getDefaultProfile()` sets `trialStartDate: now.toISOString()` locally (so clearing `localStorage` or opening an Incognito window resets the 14-day trial indefinitely). Furthermore, when `trial.isExpired === true`, no Pro exam, SRS, AI diagnostic, or study route checks `trial.isPro || !trial.isExpired`—expired users keep full access.
- **Expected Behaviour:** Track `trial_started_at` / `trial_ends_at` in server-side `user_subscriptions` keyed to authenticated `userId` (one trial per account), and enforce feature gates on both backend APIs (`/api/ai/*`, `/api/intelligence/student/entitled-questions`) and UI views (`MockExamView`, `MockExamGeneratorView`, `SpeakingAndDrillsHub`, etc.) once trial & subscription expire, while retaining a clearly scoped free tier.
- **Business Impact:** Zero conversion pressure after 14 days; users never need to pay to use paid features.
- **Proposed Fix:** Bind trial creation to authenticated `users` / `user_subscriptions` in D1 on first sign-in, enforce server-side entitlement middleware on paid AI/exam endpoints (`402/403` when expired), and gate Pro UI features behind `trial.isPro || trial.isActive` with an upgrade CTA.
- **Test Case:** Sign in with an account whose `trial_ends_at` is in the past and `status = 'expired'`; request `POST /api/ai/generate-mock-exam` and `GET /api/intelligence/student/entitled-questions` → assert HTTP `403` (`SUBSCRIPTION_REQUIRED`) and UI prompts upgrade modal.

---

### `PAY-12` — Missing Refunds, Disputes/Chargebacks, Cancellations & Financial Audit Trail
- **Priority:** `P1` (Major operational & compliance gap)
- **Affected File(s) & Line(s):** `cloudflare/d1_intelligence_migration.sql`, `supabase/migrations/001_fuji_intelligence_engine.sql`, `server.ts`, `src/components/AdminPortalView.tsx`
- **Current Behaviour:** There are no database tables for orders, transactions, subscriptions, webhook events, or refunds; no Admin refund endpoint or UI; no subscription cancellation flow; no access revocation on refund/chargeback; and no scheduled reconciliation job for pending/abandoned orders.
- **Expected Behaviour:** Add SQL migrations (`002_payments_subscriptions.sql` for D1 and parity for Supabase) defining `plans`, `payment_orders`, `payment_transactions`, `user_subscriptions`, `payment_webhook_events`, `payment_refunds`, and `payment_audit_logs`. Implement: (a) Admin RBAC-protected refund initiation (`POST /api/cashfree/refund` → Cashfree `POST /pg/orders/{order_id}/refunds`), (b) webhook handlers revoking entitlements on `REFUND_STATUS_WEBHOOK` / chargeback, (c) user self-service cancellation preserving access through `current_period_end`, and (d) scheduled reconciliation polling `CREATED`/`ACTIVE` orders older than 10 minutes via Cashfree `GET /pg/orders/{order_id}`.
- **Business Impact:** Academy cannot issue or track refunds, cannot revoke access on disputed/charged-back payments, and has zero financial audit trail or reconciliation for missed webhooks.
- **Proposed Fix:** Add `002_payments_subscriptions.sql` D1 migration, implement `/api/cashfree/refund` (Admin-only) and `/api/billing/cancel` (authenticated user), process refund/dispute webhooks, and add a scheduled reconciliation sweep (Cloudflare Cron Trigger / Express scheduler).
- **Test Case:** (1) Admin invokes `POST /api/cashfree/refund` for a `PAID` order → creates `payment_refunds` row, calls Cashfree refunds API, writes `payment_audit_logs`, and revokes `user_subscriptions` upon `REFUND_STATUS_WEBHOOK`. (2) Pending order >10m old with missed webhook is reconciled to `PAID` by the reconciliation job.

---

### `PAY-13` — `VITE_CASHFREE_APP_ID` / `VITE_CASHFREE_MODE` Exposure Risk & `.env.example` Mismatch
- **Priority:** `P2` (Important configuration hygiene)
- **Affected File(s) & Line(s):** `.env:15-19`, `.env.example:31-35`, `server.ts:37, 45-46, 853, 863, 934`
- **Current Behaviour:** `.env` defines both `CASHFREE_APP_ID`/`CASHFREE_ENV` and `VITE_CASHFREE_APP_ID`/`VITE_CASHFREE_MODE`, while `src/` never reads `VITE_CASHFREE_*` (only `server.ts` reads them as fallbacks). `.env.example` omits `VITE_CASHFREE_*` and `CASHFREE_WEBHOOK_SECRET`, and `wrangler.toml` omits all Cashfree configuration guidance.
- **Expected Behaviour:** Keep `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, and `CASHFREE_ENV` strictly server-side (no `VITE_` prefix needed because `cashfree.checkout({ paymentSessionId })` in Cashfree JS v3 only needs `mode` and `paymentSessionId`, not the App ID!). Return `mode` (`sandbox` | `production`) dynamically from `/api/cashfree/create-order` or `/api/health`, and document all required server/Cloudflare secrets in `.env.example`.
- **Business Impact:** Risk of accidental client-bundle exposure of merchant identifiers or sandbox/production mode drift between Vite build time and runtime backend environment.
- **Proposed Fix:** Remove `VITE_CASHFREE_APP_ID` and `VITE_CASHFREE_MODE` from `.env` and `server.ts` fallbacks; document `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_ENV`, and `APP_URL` in `.env.example` and Cloudflare Pages Secrets setup docs.
- **Test Case:** Search `dist/assets/*.js` after `npm run build` for `CASHFREE` strings → assert zero matches; assert `CashfreeModal` initializes Cashfree v3 SDK using `mode` returned by `POST /api/cashfree/create-order`.

---

### `PAY-14` — Unhandled Async Rejection in `setTimeout` & Stale `paymentSuccess` State on Modal Reopen
- **Priority:** `P2` (Important UI reliability)
- **Affected File(s) & Line(s):** `src/components/CashfreeModal.tsx:29-32, 92-106, 173-192`
- **Current Behaviour:** `handleSimulatePayment` wraps `fetch('/api/cashfree/create-order')` in `try/catch`, but the verification `fetch` inside `setTimeout(async () => { ... }, 1500)` (`lines 92-106`) has **no `try/catch`**, so any thrown error leaves `isProcessing` stuck at `true` forever with an unhandled promise rejection. Additionally, `paymentSuccess` and `orderSummary` (`lines 29-30`) are never reset when `isOpen` changes or `onClose` fires.
- **Expected Behaviour:** Replace `setTimeout` with structured `async/await` + `try/catch/finally` around real Cashfree SDK checkout and server verification, display actionable error banners on failure/cancellation, and reset `paymentSuccess`, `error`, `isProcessing`, and `orderSummary` whenever the modal opens/closes.
- **Business Impact:** Users encountering a network glitch during payment confirmation are stuck on a permanent `"Verifying with Cashfree..."` spinner or see a stale success screen when reopening billing.
- **Proposed Fix:** Refactor checkout into a single `async` handler with `try/catch/finally`, add an explicit error state UI, and add a `useEffect(() => { if (isOpen) { ...reset } }, [isOpen])` hook.
- **Test Case:** Trigger a rejected `fetch` on verification inside `CashfreeModal`; assert `isProcessing` returns to `false` and an error banner renders; close and reopen modal → assert `paymentSuccess === false`.

---

## 5. Target Production Cashfree Architecture & SQL Schema Summary

1. **Database Entities (D1 Migration `002_payments_subscriptions.sql` + Supabase parity):**
   - `plans` (`plan_id` PK, `tier`, `duration_days` nullable for lifetime, `prices_json` by currency, `is_active`)
   - `payment_orders` (`order_id` PK, `cf_order_id`, `user_id`, `plan_id`, `currency`, `expected_amount`, `status`, `payment_session_id`, `created_at`, `updated_at`)
   - `payment_transactions` (`id` PK, `order_id` FK, `cf_payment_id` UNIQUE, `payment_status`, `payment_method`, `amount`, `currency`, `verified_via`, `created_at`)
   - `user_subscriptions` (`user_id` PK, `plan_id`, `tier`, `status`, `trial_started_at`, `trial_ends_at`, `current_period_start`, `current_period_end`, `cancel_at_period_end`, `last_order_id`, `updated_at`)
   - `payment_webhook_events` (`id` PK, `idempotency_key` UNIQUE, `event_type`, `order_id`, `signature_verified`, `payload_sha256`, `processed_at`)
   - `payment_refunds` (`refund_id` PK, `order_id` FK, `cf_refund_id` UNIQUE, `amount`, `currency`, `status`, `reason`, `initiated_by`, `created_at`, `updated_at`)
   - `payment_audit_logs` (`id` PK, `actor_id`, `order_id`, `action`, `before_state`, `after_state`, `created_at`)
2. **Authoritative End-to-End Flow:**
   - Authenticated user → `POST /api/cashfree/create-order` (`{ planId, currency }`) → server validates session + plan catalog, inserts `CREATED` order in D1, calls Cashfree `POST /pg/orders` with `order_meta.return_url` & `order_meta.notify_url`, returns `{ orderId, paymentSessionId, mode }`.
   - Frontend loads `@cashfreepayments/cashfree-js` (`mode`) and invokes `cashfree.checkout({ paymentSessionId })`.
   - Both `POST /api/cashfree/webhook` (HMAC-SHA256 verified on raw body) and `POST /api/cashfree/verify` (server-side `GET /pg/orders/{order_id}` + `/payments` checking `PAID`, exact `order_amount`, `order_currency`, and `user_id` ownership) converge idempotently on `activateSubscriptionFromOrder()`.
   - Frontend reads `GET /api/billing/status` on sign-in and checkout completion; `localStorage` is cache-only and never authoritative.
