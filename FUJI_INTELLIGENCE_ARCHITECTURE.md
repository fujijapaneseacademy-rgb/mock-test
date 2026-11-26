# Fuji Japanese Academy — Autonomous JLPT Research & Intelligence Engine Architecture

## 1. System Overview

The Autonomous JLPT Research & Intelligence Engine extends Fuji Japanese Academy with a **7-Agent AI Pipeline** orchestrated on **Google Cloud**, powered by **Gemini models**, and persisted in **Supabase (PostgreSQL + `pgvector` + Auth + Storage)**.

All existing frontend and Express features remain intact. The new engine runs as an asynchronous backend subsystem that feeds **validated, original, teacher-approved** vocabulary, grammar, and mock exam questions into the live Academy database.

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   GOOGLE CLOUD + EXPRESS ORCHESTRATION                     │
│                                                                            │
│  Cloud Scheduler ──▶ Cloud Tasks / Express Worker ──▶ 7-Agent Pipeline     │
│                                                                            │
│  [1. Discovery] ─▶ [2. Pattern] ─▶ [3. Vocab/Grammar] ─▶ [4. Generator]    │
│                                                                │           │
│  [7. Approval]  ◀─ [6. Copyright/Dup] ◀─ [5. Linguistic Validator]         │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                        SUPABASE DATA & AUTH LAYER                          │
│  • PostgreSQL (research_sources, patterns, vocab, grammar, question_bank)  │
│  • pgvector (semantic deduplication & copyright similarity embeddings)     │
│  • Supabase Auth + RLS (student, teacher, admin roles)                     │
│  • Supabase Storage (cached listening MP3s, parsed corpus snapshots)       │
└───────────────────────────────────┬────────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────────┐
│                    EXISTING FUJI ACADEMY FRONTEND                          │
│  • TeacherPortalView (Approval Inbox) ──▶ Approves/Edits/Rejects           │
│  • AdminPortalView (Research Console) ──▶ Monitors Runs & Sources          │
│  • MockExamView / StudyDeckView / SRS ──▶ Consumes Approved Content        │
└────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. The Seven Autonomous Research Agents

Each agent is a modular TypeScript service (`server/agents/*.ts`) with strict JSON input/output contracts, structured logging to `research_agent_logs`, and idempotent retry handling.

### Agent 1: Permitted Resource Discovery Agent (`DiscoveryAgent`)
- **Purpose:** Discovers and ingests only legally permitted, whitelisted JLPT/Japanese linguistic resources.
- **Inputs:** `research_sources` allowlist table (e.g., `jlpt.jp` public samples, EDRDG JMdict/KANJIDIC2, Tatoeba CC-BY, Wiktionary, academy-uploaded syllabi), optional Google Custom Search JSON API queries restricted to allowlisted domains.
- **Checks:** Validates `robots.txt`, verifies license metadata (`CC-BY`, `CC-BY-SA`, `Public Domain`, `Academy-Owned`), enforces SSRF IP-blocking, computes SHA-256 content hash to skip unchanged pages.
- **Output:** Normalized raw text & metadata stored in `research_documents` with status `ingested`.

### Agent 2: Examination Pattern & Blueprint Analyst (`PatternAnalystAgent`)
- **Purpose:** Analyzes official JLPT (N5–N1) and NAT-TEST (5Q–1Q) structural conventions without copying copyrighted text.
- **Model:** `gemini-3.8-flash` (structured JSON extraction).
- **Responsibilities:**
  - Maps `mondai` formats (e.g., 問題1 漢字読み, 問題2 表記, 問題3 文脈規定, 問題4 言い換え類義, 問題5 用法, 文の組み立て ★, 読解, 聴解).
  - Extracts sentence-length bounds, distractor archetypes (e.g., transitive/intransitive pairs, similar-kanji traps, particle mismatches), and sectional point weights.
- **Output:** Versioned `exam_blueprints` and `pattern_templates` rows.

### Agent 3: Vocabulary, Kanji & Grammar Extractor (`LinguisticExtractorAgent`)
- **Purpose:** Extracts structured lexical and grammatical units from ingested `research_documents`.
- **Model:** `gemini-3.8-flash`.
- **Responsibilities:**
  - Extracts `vocabulary` (kanji, reading, romaji, pitch accent, POS, JLPT level, example sentence), `kanji` (onyomi, kunyomi, stroke count, radical), and `grammar` (pattern, formation formula, nuance, formation rules).
  - Cross-references against existing `extracted_vocabulary` and `extracted_grammar` to avoid duplicate entries.
- **Output:** Structured records in `extracted_vocabulary` and `extracted_grammar` linked to `source_document_id`.

### Agent 4: Original Question & Exam Generator (`QuestionGeneratorAgent`)
- **Purpose:** Synthesizes **100% original** JLPT N5–N1 and NAT-TEST practice questions using `exam_blueprints` + `extracted_vocabulary` + `extracted_grammar`.
- **Model:** `gemini-4-hydrogen` (high-reasoning Japanese linguistic synthesis).
- **Responsibilities:**
  - Generates MCQs across all 6 `QuestionCategory` types (`kanji-reading`, `vocabulary-context`, `grammar-structure`, `reading-comprehension`, `listening-comprehension`, `production-writing`).
  - Produces full `QuestionResearchData` (syntax breakdown, particle analysis, 4-option `distractorAnalysis` with `trapType`, furigana, and English translation).
  - For listening items, generates `listeningScript` + `audioText` ready for Chirp 3 HD TTS.
- **Output:** Candidate items inserted into `research_question_candidates` with status `generated`.

### Agent 5: Japanese Linguistic & Pedagogical Validator (`LinguisticValidatorAgent`)
- **Purpose:** Automated quality gate verifying Japanese naturalness, JLPT level accuracy, and unambiguous answer keys.
- **Model:** `gemini-3.8-flash` (independent critic prompt, temperature `0.1`).
- **Validation Checks:**
  1. **Unambiguous Key Check:** Confirms exactly 1 of 4 options is grammatically and semantically valid.
  2. **Level Calibration:** Verifies kanji/vocabulary/grammar do not leak N1/N2 items into N5/N4 prompts (unless furigana is provided per JLPT rules).
  3. **Furigana & Format Check:** Validates JSON schema, option count (`=== 4`), `correctIndex` bounds (`0..3`), and naturalness score (`>= 0.85`).
- **Output:** Updates candidate with `validation_score`, `validation_report`, and status `validated` (or `rejected_auto` with reason).

### Agent 6: Copyright, Originality & Deduplication Guard (`OriginalityGuardAgent`)
- **Purpose:** Guarantees zero plagiarism against source documents and zero duplication against the live `question_bank`.
- **Technology:** `gemini-embedding-001` (`pgvector` 768/1536-dim cosine similarity) + n-gram Jaccard overlap.
- **Thresholds:**
  - Max cosine similarity vs. `research_documents` `< 0.78` (blocks near-verbatim source copying).
  - Max cosine similarity vs. existing `question_bank` `< 0.88` (blocks duplicate practice questions).
- **Output:** Attaches `similarity_max_source` and `similarity_max_bank` scores; promotes passing items to `ready_for_teacher`.

### Agent 7: Teacher Approval & Live Dispatch Agent (`ApprovalDispatchAgent`)
- **Purpose:** Routes verified candidates into the **Teacher Approval Inbox** (`TeacherPortalView.tsx`) and promotes teacher-approved items to live Student Exams & SRS Decks.
- **Responsibilities:**
  - Publishes `ready_for_teacher` items into `question_bank` with `approvalStatus = 'pending_review'`.
  - Records `teacher_review_events` when a teacher approves, edits, or rejects an item.
  - On `approved`, optionally triggers Chirp 3 HD TTS pre-caching for listening items and creates corresponding `SRSCard` / `StudyDeck` entries.

---

## 3. Google Cloud + Gemini + Supabase Architecture

| Layer | Technology | Role in Architecture |
| :--- | :--- | :--- |
| **Compute & API** | Google Cloud Run + Express (`server.ts`) | Hosts existing SPA + REST APIs + Research Engine routes (`/api/research/*`) |
| **Scheduling & Queue** | Cloud Scheduler + Cloud Tasks | Triggers weekly/daily discovery runs and fans out per-level generation jobs safely within rate limits |
| **AI Reasoning** | Gemini API (`@google/genai`) | `gemini-3.8-flash` (extraction, validation), `gemini-4-hydrogen` (original exam synthesis), `gemini-embedding-001` (vectors) |
| **Discovery Search** | Google Custom Search JSON API (optional, allowlisted) | Discovers newly published public JLPT sample/grammar pages on whitelisted domains only |
| **Audio Synthesis** | Google Cloud Text-to-Speech (Chirp 3 HD) | Generates native Japanese multi-speaker listening audio for approved listening questions |
| **Primary Database** | Supabase PostgreSQL + `pgvector` | Stores all research provenance, extracted vocab/grammar, question candidates, live question bank, and embeddings |
| **Auth & Security** | Supabase Auth + RLS + Express RBAC Middleware | Enforces `student`, `teacher`, and `admin` permissions across APIs and database tables |
| **Artifact Storage** | Supabase Storage | Stores cached listening MP3s and sanitized source snapshots |

---

## 4. Non-Destructive Integration Strategy

1. **Dual-Read / Progressive Sync:** Existing `src/data/*.ts` static datasets remain as instant fallback seeds. When Supabase is configured, `App.tsx` and `TeacherPortalView.tsx` fetch approved questions from `/api/question-bank` and merge/replace local seeds seamlessly.
2. **Existing Endpoints Untouched:** `/api/ai/diagnose`, `/api/ai/research-question`, `/api/ai/generate-mock-exam`, `/api/cashfree/*`, `/api/tts`, `/api/auth/google`, and `/api/cloud/*` continue operating identically.
3. **Feature-Flagged Engine:** Research routes are gated behind `ENABLE_RESEARCH_ENGINE=true` and `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`, so local development without Supabase continues working with zero regressions.
