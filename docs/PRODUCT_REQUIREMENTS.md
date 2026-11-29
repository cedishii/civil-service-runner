# Product Requirements

**Status:** Proposed (2026-11-29). The MVP scope below **needs the owner's approval**. Requirement IDs (FR-, NFR-) are referenced from [FEATURES.md](FEATURES.md) and from tests.

## 1. User workflows

### W1: Import to play (the MVP workflow, spec section 18)

1. Open the app (sign in, or continue as guest for local practice).
2. Create a reviewer ("Civil Service – Professional").
3. Import a PDF or DOCX.
4. See processing status per chapter (pending / processing / completed / failed / needs review), a cost/time estimate first, and a report at the end listing any unreadable pages.
5. Browse the generated outline and questions; approve, edit, regenerate or delete; bulk-approve validated ones.
6. Start the endless runner on that reviewer.
7. Meet questions during the run (gates, checkpoints, knowledge doors).
8. Answer; get immediate feedback and explanations.
9. Earn quills/XP; finish the run.
10. See the results: run score **and** knowledge report.
11. See academic performance and weak topics in Progress.
12. Retry incorrect questions from the error notebook.

### W2: Daily review

Home shows "12 reviews due". One tap starts a session from due items, as a run or as practice cards.

### W3: Exam prep plan (post-MVP)

Set the exam date and daily minutes; get a realistic plan with warnings if it doesn't fit.

## 2. Functional requirements

### Reviewer and import
- **FR-1** Users create, rename, archive and delete multiple independent reviewers, each with its own documents, outline, questions, settings and progress.
- **FR-2** Import PDF (text-based) and DOCX in the MVP. PPTX, TXT/Markdown, images and scanned PDFs follow. A format is listed as supported only after it is implemented **and** tested.
- **FR-3** No document template required; structure (chapters, sections, topics) is detected dynamically.
- **FR-4** Existing Q&A in documents is extracted in its original wording with the answer key and explanations (Scenario A); lessons produce generated questions (Scenario B); mixed documents get both, without duplicates (Scenario C).
- **FR-5** Large documents are processed chapter by chapter in background jobs, with per-chapter status and per-chapter retry.
- **FR-6** The processing report lists unreadable or low-quality pages by page number and never claims complete extraction when it isn't.
- **FR-7** A cost and time estimate is shown before processing large documents; generation limits are configurable per reviewer.

### Questions
- **FR-10** Question types (MVP): MCQ (single), true/false, identification, fill-in-the-blank, numeric. Post-MVP: matching, ordering, multi-select, short answer, scenario, analytical, code interpretation/output, formula entry.
- **FR-11** Every question has the fields in DATA_MODELS §3, including source page/section and validation status.
- **FR-12** Generated questions pass the validation pipeline (AI_SYSTEM §6); low-confidence items never silently enter study pools.
- **FR-13** Users can approve, edit (question, choices, answer, explanation), regenerate, delete, change difficulty or type, view the source page, add more questions, and report incorrect items, individually or in bulk.
- **FR-14** Reviewer setting: allow validated-but-unreviewed questions in study sessions (default off).

### Game
- **FR-20** 3D three-lane endless runner: lane switching, jump, slide, obstacles, quills, power-ups, rising speed/difficulty, distance, high score, pause/resume, game over.
- **FR-21** Swipe, keyboard and optional on-screen controls.
- **FR-22** Question encounters: gates, checkpoints, knowledge doors (MVP); gauntlet and guardian (MVP if time allows, otherwise post-MVP).
- **FR-23** Question-specific time allowances; complex/math questions pause the run.
- **FR-24** Wrong answers never end a run; feedback and explanations are always shown.
- **FR-25** No network or AI calls during a run; session packs are prepared beforehand.

### Learning
- **FR-30** Every answer from every mode is recorded and feeds FSRS scheduling and topic mastery.
- **FR-31** Adaptive session building: due reviews, weak topics, new material, with coverage rules.
- **FR-32** Progress: mastery by subject/chapter/topic with coverage and an evidence threshold; weak topics; recent accuracy; study time vs game time; questions answered/mastered; upcoming reviews.
- **FR-33** Error notebook with retry.
- **FR-34** Practice mode (cards, no running) for every question type.

### Post-MVP (planned, not committed)
Study plans, reminders, flashcards, AI study assistant, mock exams (including a Civil Service mode with Professional/Subprofessional distributions), more game modes, cosmetics shop, achievements, ghost runs, friend challenges, more import types.

## 3. Non-functional requirements

### Performance
- **NFR-1** Runner: p95 frame time ≤ 18 ms on a mid-range 2022+ Android phone in the packaged app; ≥ 30 fps on the low preset on ≤ 4 GB RAM devices (TD-004 gate).
- **NFR-2** Cold start to the home screen ≤ 3 s, to the first run ≤ 5 s (mid-range device).
- **NFR-3** Lane-change input latency ≤ 50 ms.
- **NFR-4** No AI models or full documents loaded on the device during gameplay; game memory ≤ 400 MB.

### Reliability
- **NFR-10** Processing jobs are idempotent and resumable; a chapter failure never loses other chapters.
- **NFR-11** Offline play; answer events sync later without loss or duplication (`client_event_id`).
- **NFR-12** User data is never silently discarded; destructive actions confirm first.

### Security and privacy
- **NFR-20** Row Level Security on every table; private storage with short-lived signed URLs.
- **NFR-21** Upload validation: type by magic bytes, max 100 MB / 1,500 pages (proposal), reject encrypted files, never execute macros, malware scan, sandboxed parsing with time/memory limits.
- **NFR-22** No secrets in the repo or the client; provider keys only on the worker/edge; `.env.example` documents the variables.
- **NFR-23** User-controlled deletion of documents and accounts, including derived data and embeddings (DATA_MODELS §5).
- **NFR-24** Privacy notice explains what is uploaded, which providers process it, how long it is kept, and how to delete it. Consent per purpose (Philippine Data Privacy Act, RA 10173).
- **NFR-25** Uploaded material is never shared with other users or redistributed; generated items are transformative and limited; no reproduction of whole copyrighted books.
- **NFR-26** An in-app report button on every AI-generated item (Google Play AI-content policy).

### Accessibility and UX
- **NFR-30** Text scalable to 200%; contrast WCAG AA; colour never the only signal; reduced-motion mode; touch targets ≥ 44 px.
- **NFR-31** Readable math on a 360-px-wide screen (KaTeX with horizontal scroll for long expressions).

### Maintainability
- **NFR-40** Pillars are separate packages with lint-enforced import boundaries.
- **NFR-41** AI providers are replaceable through interfaces; prompts are versioned files.
- **NFR-42** Documentation is updated in the same change as the code (CLAUDE.md rules).

## 4. MVP scope (proposed)

| In the MVP | Post-MVP (important) | Long-term |
|---|---|---|
| Reviewers, PDF (text) + DOCX import, chapter-level processing with status and report | PPTX, images, scanned PDFs + OCR, math OCR | EPUB, URLs, YouTube, audio, handwriting |
| Question types: MCQ, T/F, identification, fill-blank, numeric | matching, ordering, multi-select, scenario, code types, formula entry | diagram questions (vision) |
| Validation pipeline + approval UI + reporting | regeneration with custom instructions | community-reviewed shared sets |
| Runner: lanes/jump/slide, obstacles, quills, 2 power-ups, gates, checkpoints, knowledge doors | gauntlet, guardian bosses, more power-ups, ghost run | multiplayer challenges |
| Practice mode, error notebook | flashcards, mock exams, study plans, reminders | AI companion |
| FSRS + topic mastery + session builder + progress screen | Elo difficulty calibration, per-user FSRS optimisation | cross-subject recommendations |
| One environment, one character (placeholder or simple stylized) | cosmetics shop, more characters and worlds | AI asset pipeline at scale |
| KaTeX rendering, numeric input | MathLive equation input, step-by-step solutions | handwriting math input |
| Email/Google sign-in, Supabase sync | AI study assistant | classes/teachers |

## 5. Dependencies

- Owner approvals: TD-003/004/005/007/009/019, MVP scope, art theme, AI budget.
- Accounts the owner must create (free tiers first): Supabase, an AI provider API key with a spend limit, Google Play Console ($25 one-time) when publishing, Apple Developer ($99/year) if publishing on iOS.
- A real Android phone for the performance gate.
