# Fuji Japanese Academy — API Credentials & Cost Estimation

## 1. Required Credentials & Environment Variables

### Existing Credentials (Already in `.env.example` — Keep Intact)
| Variable | Purpose | Where Used |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Gemini AI (`gemini-3.8-flash`, `gemini-4-hydrogen`, `gemini-2.5-flash`) | `server.ts` |
| `GOOGLE_TTS_API_KEY` | Google Cloud Text-to-Speech (Chirp 3 HD Japanese voices) | `server.ts` (`/api/tts`) |
| `VITE_GOOGLE_CLIENT_ID` | Google Sign-In & One Tap OAuth 2.0 Web Client ID | `server.ts`, `GoogleSignInButton.tsx` |
| `CASHFREE_APP_ID` / `CASHFREE_SECRET_KEY` / `CASHFREE_ENV` | Cashfree Payment Gateway | `server.ts` |
| `TURNSTILE_SECRET_KEY` / `VITE_TURNSTILE_SITE_KEY` | Cloudflare Turnstile bot protection | `server.ts` |
| `CLOUDFLARE_ACCOUNT_ID` / `KV` / `D1` / `API_TOKEN` | Existing student progress cloud sync | `server.ts` |

### New Credentials Required for the Research & Intelligence Engine
| Variable | Provider | Scope / Permission | Required? |
| :--- | :--- | :--- | :--- |
| `SUPABASE_URL` | Supabase | Project REST/PostgREST URL | **Yes (Phase 1+)** |
| `SUPABASE_ANON_KEY` | Supabase | Public anon key (client-safe, RLS-enforced) | **Yes (Phase 1+)** |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase | Server-only admin key for 7-agent writes (never expose to client) | **Yes (Phase 1+)** |
| `ENABLE_RESEARCH_ENGINE` | App Config | Feature flag (`true` / `false`) | **Yes (Phase 1+)** |
| `RESEARCH_CRON_SECRET` | App / GCP | Shared secret or OIDC audience for Cloud Scheduler → `/api/research/runs` | **Yes (Phase 5)** |
| `GOOGLE_SEARCH_API_KEY` | Google Cloud | Custom Search JSON API (restricted to allowlisted domains) | Optional (Phase 2) |
| `GOOGLE_SEARCH_CX` | Google Cloud | Programmable Search Engine ID | Optional (Phase 2) |
| `GCP_PROJECT_ID` / `CLOUD_TASKS_QUEUE` | Google Cloud | Cloud Run + Cloud Tasks async job dispatch | Optional (Phase 5) |

---

## 2. Google Cloud APIs to Enable
1. **Generative Language API (Gemini API)** — Already active via `GEMINI_API_KEY` (or Vertex AI Gemini if migrating to GCP IAM).
2. **Cloud Text-to-Speech API** — Already supported via `GOOGLE_TTS_API_KEY` for Chirp 3 HD listening audio.
3. **Cloud Run Admin API** — Hosts Express + Vite production container.
4. **Cloud Scheduler API & Cloud Tasks API** — Triggers scheduled research runs and async agent fan-out.
5. **Custom Search API** *(Optional)* — Only if automated web discovery beyond static `research_sources` feeds is desired.

---

## 3. Estimated Monthly Costs (Baseline Academy Workload)

Assumptions for a typical weekly autonomous cycle generating **~200 new validated JLPT questions/month** (40 per level N5–N1) plus normal student diagnostic/TTS usage:

| Service | Usage Estimate | Estimated Monthly Cost (USD) | Notes |
| :--- | :--- | :--- | :--- |
| **Supabase** | Free Tier (`500 MB` DB, `1 GB` Storage, `50k` MAUs) or Pro (`$25/mo`) | **$0 – $25** | Free tier covers initial launch (`pgvector` included); Pro recommended for production backups & higher egress |
| **Gemini API** (`gemini-3.8-flash` + `gemini-4-hydrogen` + `gemini-embedding-001`) | ~2M input tokens + ~800k output tokens/month for extraction, generation, validation & embeddings | **$3 – $12** | Flash handles extraction/validation cheaply; Hydrogen used selectively for original question synthesis |
| **Google Cloud Run** | 1 service, scale-to-zero or min 1 instance, low-medium traffic | **$0 – $15** | Fits largely within GCP Free Tier (2M requests, 360k vCPU-sec/mo) |
| **Cloud Scheduler & Cloud Tasks** | 4–30 jobs/month + ~200 task dispatches | **$0 – $0.30** | First 3 Scheduler jobs and 1M Cloud Tasks ops/mo are free |
| **Google Cloud TTS (Chirp 3 HD)** | ~100k–250k characters/month (cached in disk / Supabase Storage) | **$0 – $8** | Caching prevents re-synthesizing identical listening scripts |
| **Google Custom Search API** *(Optional)* | < 100 queries/day (free tier = 100/day) | **$0** | Free up to 100 search queries/day; `$5` per 1,000 queries beyond |
| **Total Estimated Monthly Cost** | | **~$3 – $60 / month** | **~$3–$15/mo** on Free Tiers; **~$35–$60/mo** on Supabase Pro + dedicated Cloud Run |

---

## 4. Cost-Control Guardrails
- **Token Budget Cap:** Each `research_runs` job enforces `maxQuestionsPerRun` (default `10`) and `maxTokensPerRun`.
- **SHA-256 Content Hashing:** `DiscoveryAgent` skips unchanged documents before invoking Gemini.
- **Audio Caching:** `server.ts` already caches TTS MP3s by content hash; extend cache persistence to Supabase Storage so Cloud Run restarts never re-bill identical audio.
