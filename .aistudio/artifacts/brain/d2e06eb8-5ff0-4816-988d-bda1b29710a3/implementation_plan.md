# JLPT & NAT-TEST Comprehensive Exam Simulator & Research Hub

Fuji Japanese Academy's Exam Simulator is an authentic, full-spectrum Japanese proficiency testing and research platform replicating both the official **JLPT (Japanese-Language Proficiency Test, N5–N1)** and **NAT-TEST (Nihongo NAT-TEST, 5Q–1Q)**. Designed around the goal of clearing the official exams through rigorous mock testing and deep question analysis, it combines real-time exam conditions, sectional cutoff grading, and an interactive AI Research Breakdown engine for every question.

### User Review & Critical Decisions

> [!IMPORTANT]
> The following architectural parameters were confirmed during Phase 1 clarification:
> - **Exam System Structure**: Dual-track architecture featuring dedicated, authentic modes for both **JLPT (N5 to N1)** and **NAT-TEST (5Q to 1Q)** with level-specific time limits, sectional divisions, and official scoring rubrics.
> - **Test-Taking Modes**: Dual operational modes:
>   1. *Timed Authentic Exam Mode*: Official exam conditions with countdown timers, sectional locks, OMR bubble grid navigation, and post-exam scaled score certificates with sectional pass/fail cutoffs.
>   2. *Flexible Study & Research Mode*: Untimed practice allowing students to research any question instantly, inspect grammar patterns, and master difficult problem types.
> - **Research & Review Feature**: Real-time Gemini AI Question Breakdown featuring syntactic parsing, grammar rule citations, distractor/wrong-option traps analysis, multi-speed native audio pronunciation, and generated practice variations.

---

### 1. Overview & Core Concept

- **What It Does**:
  - Delivers a true-to-life exam hall experience replicating the official test papers, booklets, and OMR answer sheets of both JLPT and NAT-TEST across all difficulty tiers:
    - **N5 / 5Q** (Introductory / Elementary Level)
    - **N4 / 4Q** (Basic Japanese)
    - **N3 / 3Q** (Intermediate Bridge)
    - **N2 / 2Q** (Pre-Advanced Business / Academic)
    - **N1 / 1Q** (Advanced / Native-Adjacent Proficiency)
  - Implements official sectional scoring and pass/fail thresholds (e.g. JLPT minimum 19/60 per section; NAT-TEST minimum 25% per section + 60%/70% overall).
  - Provides a deep **Question Research Hub** for every single question: breaks down the grammar pattern, explains why each distractor was designed to mislead, displays kanji readings and ruby furigana, and plays native Japanese audio.
- **Target Audience / Persona**:
  - Test candidates preparing for upcoming JLPT (July / December) or NAT-TEST (held 6 times per year: Feb, Apr, Jun, Aug, Oct, Dec) for university admissions, Japanese visas, specified skilled worker (SSW) programs, or corporate job qualifications.
  - Self-studiers who struggle with mock test score plateaus and need to understand *why* they missed a question.
- **Key Value**:
  - Solves the biggest frustration with traditional mock exams: instead of just showing an answer key ("Option 3 is correct"), students get a comprehensive diagnostic breakdown that deconstructs the grammar rule, identifies the trap in other choices, and helps them retain the knowledge so they pass the real exam.

---

### 2. User Experience & Visual Design

#### Aesthetic Direction
- Replicates the disciplined, scholarly aesthetic of official Japanese examination materials combined with modern, distraction-free digital ergonomics.
- Paper-like washi texture tones, crisp hairline dividers, sumi ink typography (`Noto Sans JP` and `Plus Jakarta Sans`), and authentic vermilion/seal accents (*hanko* stamp aesthetics) for pass/fail certification.
- Strict anti-slop principles: No decorative floating pills, no generic gradients, high contrast text legibility, and strict `tabular-nums` for timers and section marks.

#### Color Palette & Mood
- **Exam Canvas (60%)**: `#FAF9F6` (porcelain washi paper) / dark mode sumi slate `#0F141C`.
- **Card Surfaces & Booklet Frames (30%)**: Pure white `#FFFFFF` / slate `#18202F` with 1px hairline border `#E2E8F0`.
- **Accent Budget (10%)**:
  - *Indigo Test Hall Blue (`#1E3A8A` / `#2563EB`)*: Active question indicators, section headers, audio waveform markers.
  - *Torii Vermilion (`#DC2626` / `#B91C1C`)*: Official exam seals, timer alerts under 5 minutes, bookmark tags.
  - *Tatami Bamboo Jade (`#059669`)*: Verified correct answers and passed cutoff badges.
  - *Amber Warning (`#D97706`)*: Sectional cutoff risk warnings.

#### Key User Flows & Views
1. **Exam Track & Level Selector Hub**:
   - Primary toggle: **[JLPT Track (日本語能力試験)]** vs **[NAT-TEST Track (日本語NAT-TEST)]**.
   - Level Selector bar:
     - JLPT: `N5` · `N4` · `N3` · `N2` · `N1`
     - NAT-TEST: `5Q` · `4Q` · `3Q` · `2Q` · `1Q`
   - Mode Selector:
     - **Authentic Timed Exam**: Official section timing, timer countdown, strict section transition, simulated exam pressure.
     - **Study & Research Mode**: Untimed, instant feedback toggle, inline "Research (研究)" trigger on every question.
2. **Authentic Exam Hall Interface**:
   - **Header**: Exam name (e.g. *2025 JLPT N3 Mock Exam #1* / *2025 NAT-TEST 3Q Simulation*), current section countdown timer with pause/resume and warning notifications.
   - **Main Question View**: Authentic Japanese test booklet typography:
     - Section Title: e.g., 言語知識（文字・語彙）(Language Knowledge: Vocabulary), 読解 (Reading Comprehension), 聴解 (Listening).
     - Problem classification: 問題1, 問題2, with authentic instructions (e.g., _の 言葉の 読み方として 最も よい ものを、1・2・3・4から 一つ 選びなさい).
     - Furigana ruby support with quick toggle (Show / Hide / Kanji Only).
   - **OMR Answer Sheet & Question Navigator**:
     - Sticky bottom/side palette displaying bubble statuses: *Answered*, *Unanswered*, *Flagged for Review*.
     - Quick jump to any question or section.
3. **Question Research Drawer & AI Breakdown (研究ドロワー)**:
   - Available immediately in Research Mode, or during review of completed exams.
   - **Syntactic Anatomy**: Parses the sentence into grammatical units (Subject, Topic, Particles, Verb Stem, Conjugation form).
   - **Grammar Rule Spotlight**: Target pattern name, JLPT/NAT frequency level, grammatical formula (e.g. `V-て + からでないと`), clear nuance comparison.
   - **Distractor Analysis (なぜ他の選択肢は間違いか)**: Detailed explanation for choices 1, 2, 3, 4 showing why options are incorrect or what common learner pitfall they target.
   - **Native Pronunciation Audio Player**: Web Speech API native Japanese voice synthesizer with variable speed controls (0.75x slow, 1.0x normal, 1.25x brisk).
   - **Dynamic "Try Similar Question"**: Generates a one-click practice question testing the exact same grammar point via Gemini 3.8 Flash.
4. **Official Score Certificate & Diagnostic Report**:
   - Scaled score calculation according to official standards (e.g., JLPT 180 points scale, NAT-TEST 180/200 scale).
   - Sectional breakdown table showing earned points vs sectional passing cutoff (e.g., JLPT Section Minimum: 19/60).
   - Pass / Fail official certificate graphic with authenticated Japanese seal (*Fuji Academy Academic Board*).
   - Detailed radar diagnostic across Kanji, Vocabulary, Grammar, Reading, and Listening.

---

### 3. Key Product Decisions & Trade-Offs

| Decision | Chosen Approach | Why | Alternatives Considered |
|---|---|---|---|
| **Dual-Track Data Architecture** | Unified question schema with `examTrack: 'jlpt' \| 'nat_test'` and specific section groupings | Enables maximum code reuse while honoring the distinct sectional structure of NAT-TEST (3 sections: Characters/Vocab, Grammar/Reading, Listening) vs JLPT | Maintaining two completely separate apps was rejected as redundant and harder to maintain |
| **Official Cutoff Engine** | Dual-condition grading: Overall score threshold AND sectional point cutoffs | Real exams fail students if they score 0 in one section even if total is high. Replicating sectional minimums teaches authentic exam strategy | Simple percentage scoring was rejected as misleading to students |
| **Instant Research vs Timed Mode** | Two distinct modes: "Authentic Timed Exam" (clean, non-revealing) and "Study & Research Mode" (interactive, educational) | Candidates need both rigorous simulation for stamina and flexible granular study to learn from mistakes | Mixing both simultaneously breaks the timed test simulation |
| **AI Question Breakdown Engine** | Instant structured client cache + on-demand Gemini 3.8 Flash deep analysis with fallback to pre-compiled rubrics | Zero latency for standard test questions, plus rich dynamic AI insights for deep grammar questions and alternative variations | Pure AI generation for every question causes rate limits and latency; pure static data lacks interactive depth |

---

### 4. Technical Architecture & Data Strategy

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                    Fuji Japanese Academy Exam Simulator                      │
│                           Client (React 19 + Vite)                           │
├───────────────────────┬──────────────────────────┬───────────────────────────┤
│ Track: JLPT (N5–N1)   │ Track: NAT-TEST (5Q–1Q)  │ Mode: Timed vs Research   │
└───────────┬───────────┴────────────┬─────────────┴─────────────┬─────────────┘
            │                        │                           │
┌───────────▼────────────────────────▼───────────────────────────▼─────────────┐
│                           Mock Exam View Controller                          │
├────────────────────────────────────┬─────────────────────────────────────────┤
│ 1. Authentic Test Booklet View     │ 2. OMR Bubble Sheet & Section Matrix    │
│    - Problem Instructions (問題)    │    - Question Status Palette            │
│    - Furigana Ruby Engine          │    - Flag for Review                    │
│    - Multi-speed Audio Player      │    - Time Remaining Alerts              │
├────────────────────────────────────┴─────────────────────────────────────────┤
│ 3. Question Research Drawer (AI Breakdown & Grammar Deep-Dive)               │
│    - Syntactic Analysis & Particle Nuances                                   │
│    - Distractor Analysis (Why options 1, 2, 4 are wrong)                     │
│    - Grammar Rule Encyclopedia Link                                          │
│    - Gemini-powered "Similar Question Generator"                             │
├──────────────────────────────────────────────────────────────────────────────┤
│ 4. Official Certification & Sectional Cutoff Evaluator                       │
│    - JLPT: 180-point scale + 19/60 sectional minimums                        │
│    - NAT-TEST: 25% sectional minimums + 60%/70% overall pass                 │
└────────────────────────────────────┬─────────────────────────────────────────┘
                                     │
                    ┌────────────────┴────────────────┐
                    │                                 │
     ┌──────────────▼──────────────┐   ┌──────────────▼──────────────┐
     │   Exam Data & Rule Repos    │   │     Express Server Proxy    │
     │   - jlptExamsData.ts        │   │     (server.ts / :3000)     │
     │   - natTestExamsData.ts     │   ├─────────────────────────────┤
     │   - grammarReferenceData.ts │   │ POST /api/ai/research-q     │
     │   - local encrypted storage │   │ POST /api/ai/gen-variation  │
     └─────────────────────────────┘   └──────────────┬──────────────┘
                                                      │
                                       ┌──────────────▼──────────────┐
                                       │    @google/genai SDK        │
                                       │   (gemini-3.8-flash)        │
                                       └─────────────────────────────┘
```

#### Core Data Schemas

1. **`ExamTrack`**: `'jlpt' | 'nat_test'`
2. **`ExamLevel`**: `'N5' | 'N4' | 'N3' | 'N2' | 'N1' | '5Q' | '4Q' | '3Q' | '2Q' | '1Q'`
3. **`ExamQuestion`**:
   - `id`: string
   - `track`: `'jlpt' | 'nat_test'`
   - `level`: string
   - `sectionId`: string (e.g. `'vocab'` | `'grammar_reading'` | `'listening'`)
   - `mondaiNumber`: number (e.g. Mondai 1: Kanji readings, Mondai 2: Orthography, Mondai 3: Contextual vocabulary)
   - `prompt`: string (with ruby / bracket furigana support)
   - `contextText`?: string (for reading comprehension passages)
   - `options`: string[] (4 choices)
   - `correctIndex`: number (0-3)
   - `audioUrl`?: string (for listening section)
   - `researchData`:
     - `grammarPoint`: string
     - `grammarFormula`: string
     - `englishExplanation`: string
     - `particleAnalysis`?: string
     - `distractorAnalysis`: { optionIndex: number; text: string; explanation: string }[]
     - `translation`: string
4. **`ExamDefinition`**:
   - `id`: string
   - `track`: `'jlpt' | 'nat_test'`
   - `level`: string
   - `title`: string
   - `totalDurationMinutes`: number
   - `sections`: {
       `id`: string;
       `titleJapanese`: string;
       `titleEnglish`: string;
       `durationMinutes`: number;
       `maxPoints`: number;
       `passMark`: number;
     }[]
   - `overallPassScore`: number
   - `maxTotalScore`: number
   - `questions`: ExamQuestion[]
5. **`ExamSubmissionResult`**:
   - `examId`: string
   - `track`: `'jlpt' | 'nat_test'`
   - `level`: string
   - `totalScore`: number
   - `maxScore`: number
   - `passedOverall`: boolean
   - `passedAllSections`: boolean
   - `passedFinal`: boolean
   - `sectionScores`: { sectionId: string; title: string; earned: number; max: number; passed: boolean }[]
   - `answers`: Record<string, number>
   - `timeSpentSeconds`: number

---

### Step-by-Step Implementation Strategy (Phase 3 Plan)

1. **Step 1: Data Architecture & Type Expansion**:
   - Expand `src/types/index.ts` to support dual-track `ExamTrack` (`'jlpt' | 'nat_test'`), authentic section division, and granular `researchData` schema.
   - Build `src/data/examCatalogData.ts` featuring comprehensive mock tests for both JLPT (N5–N1) and NAT-TEST (5Q–1Q) with realistic past-year style questions, reading passages, and audio prompts.
2. **Step 2: Question Research Drawer Component (`ExamResearchDrawer.tsx`)**:
   - Create a slide-over / expandable drawer that activates whenever a student clicks "Research Question" or reviews test answers.
   - Embed syntax breakdown, grammar pattern references, distractor trap explanations, and native speech audio with 0.75x/1.0x/1.25x speed toggling.
   - Connect to `/api/ai/research-q` for real-time Gemini AI interactive breakdowns and similar variation generation.
3. **Step 3: Redesigned Mock Exam View (`MockExamView.tsx`)**:
   - Build the Dual-Track Switcher (`JLPT` vs `NAT-TEST`) with matching levels (`N5–N1` vs `5Q–1Q`).
   - Implement mode toggle: *Authentic Timed Exam* vs *Flexible Study & Research*.
   - Render the authentic Japanese test booklet interface (問題 instructions, ruby furigana, OMR answer palette).
   - Integrate the official sectional countdown timer with section auto-transition and warning states.
4. **Step 4: Official Score Certificate & Sectional Diagnostic**:
   - Implement the official scoring engine calculating sectional minimums (19/60 for JLPT, 25% for NAT-TEST) and overall pass score.
   - Build an official printable/downloadable Japanese certificate view with *Fuji Japanese Academy* seal (*hanko*), pass/fail verdict, and actionable study recommendations.
5. **Step 5: Backend API Proxy Endpoints**:
   - Add `/api/ai/research-question` and `/api/ai/generate-variation` in `server.ts` powered by `@google/genai` (Gemini 3.8 Flash).
6. **Step 6: Verification & Compilation**:
   - Run `compile_applet` and `lint_applet` to verify clean build and flawless execution.
