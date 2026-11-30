# Technical Decisions

Each important decision gets one entry. Decisions are never silently replaced. To change one, add a new entry that **supersedes** the old one and mark the old one `Superseded by TD-xxx`.

Statuses: **Proposed** (waiting for the owner's approval) · **Accepted** · **Superseded** · **Rejected**.

On 2026-11-29 the owner approved all recommendations; TD-002–TD-018 are **Accepted**, and TD-019 was resolved as all-rights-reserved.

| ID | Decision | Status |
|---|---|---|
| TD-001 | Working name is temporary and not an architectural dependency | Accepted |
| TD-002 | Monorepo with independent packages per pillar | Accepted |
| TD-003 | Client: TypeScript + React + Vite, packaged with Capacitor (Android/iOS) and as a PWA | Accepted |
| TD-004 | Game engine: Three.js in a framework-free package, behind a real-device performance gate; Unity is the fallback | Accepted |
| TD-005 | Backend: Supabase (Postgres, Auth, Storage, RLS, pgvector, Queues) | Accepted |
| TD-006 | Document processing in a separate Python worker | Superseded by TD-020 (for the MVP) |
| TD-007 | AI through a provider-neutral interface; Claude as the default provider | Accepted |
| TD-008 | Retrieval: pgvector + Postgres full-text (hybrid); embeddings via a swappable provider | Accepted |
| TD-009 | OCR: local first; Mistral OCR / Mathpix as paid add-ons, off until approved | Accepted |
| TD-010 | Spaced repetition: FSRS (`ts-fsrs`) per question | Accepted |
| TD-011 | Topic mastery from FSRS recall estimates plus an evidence threshold | Accepted |
| TD-012 | Math: LaTeX as stored form, KaTeX to render, MathLive to input, SymPy to validate | Accepted |
| TD-013 | Question pool gating by validation and approval status | Accepted (from the product spec) |
| TD-014 | Runner movement: custom kinematic lane controller, fixed timestep, seeded RNG, no physics engine | Accepted |
| TD-015 | Wrong answers never end a run; collisions do | Accepted |
| TD-016 | Offline-first play: no AI calls during gameplay | Accepted |
| TD-017 | Art: placeholder primitives first; AI asset pipeline later, no paid tools without approval | Accepted |
| TD-018 | Testing tools: Vitest, Playwright, pytest, golden document fixtures | Accepted |
| TD-019 | Licence and visibility: private repo; MIT licence kept for now but flagged | Accepted: all rights reserved |
| TD-020 | Document pipeline runs on the device in TypeScript (supersedes TD-006 for the MVP) | Accepted |
| TD-021 | Deterministic math checks in TypeScript; SymPy deferred with the worker (amends TD-012) | Accepted |
| TD-022 | Local-first storage (IndexedDB); Supabase sync waits for an owner-created project (amends TD-005) | Accepted |
| TD-023 | Bundled Civil Service content from Mock Reviewer PH (MIT) plus original Math Starter | Accepted |
| TD-024 | Android builds use Capacitor 8 with a portable JDK 21 | Accepted |
| TD-025 | Free AI providers with the user's own key (Groq default, OpenRouter, Gemini, any OpenAI-compatible API) | Accepted |
| TD-026 | Runner-style shop: characters, boards with abilities, power-up upgrades, consumables (quills only) | Accepted |
| TD-027 | Mastery counts a question's recall only while its latest answer is correct | Accepted |
| TD-028 | Visual overhaul on Kenney CC0 kits (Fantasy Town, Platformer, Mini Characters) with a new WorldView; procedural view kept as a fallback | Accepted |
| TD-029 | Game modes as a sim option (`city`, `temple`); WebAudio engine with file-or-generated music and Kenney CC0 sound effects | Accepted |
| TD-030 | World areas per mode (view-only), lazily built tiles by area/kind, 3D lobby with an activity scheduler, layered intensity music | Accepted |
| TD-031 | Trains as a long obstacle kind with a length; town pacing; gated start countdown; louder mastered music | Accepted |
| TD-032 | Trimmed chunks with safe seams and reachability checks; curved-world shader; visual-only tricks; anti-farming question rotation | Accepted |
| TD-033 | Clean-synthesis soundtrack with song form, recorded CC0 jingles, accumulation-free pose layer, launch splash and audio unlock, themed design system | Accepted |
| TD-034 | Persistent shuffled question deck, reading-time gate allowance, sampled adaptive soundtrack, minor obstacles with stumble, obstacle library | Accepted |

---

## TD-001: Working name is temporary

- **Date:** 2026-11-29 · **Status:** Accepted
- **Context:** The product spec calls the name temporary and requires that it is not baked into the architecture.
- **Decision:** The repository is `civil-service-runner`. Code uses neutral package names (`@app/game`, `@app/question-engine`, …). The display name lives in one config value (`APP_DISPLAY_NAME`) and in the store listings. Nothing in data models, APIs or storage paths contains the name or "civil service".
- **Consequences:** Rebranding later means changing one config value, store metadata and (optionally) the repo name. GitHub redirects renamed repos.

## TD-002: Monorepo with one package per pillar

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Context:** The spec requires the game engine, reviewer engine and learning system to be independent and separately maintainable.
- **Decision:** One git repo, pnpm workspaces:
  ```
  apps/client            React app shell (screens, navigation, reviewer UI)
  packages/game          3D runner (Three.js). Knows nothing about subjects or AI.
  packages/questions     Question schema, types, answer checking, rendering helpers
  packages/learning      FSRS scheduling, mastery, session selection
  packages/contracts     Shared TypeScript types + JSON Schemas (generated from one source)
  services/worker        Python document pipeline + AI generation + validation
  supabase/              SQL migrations, RLS policies, seed data
  ```
  Allowed dependency directions: `client -> game, questions, learning, contracts`; `game -> contracts` only; `learning -> contracts`; `questions -> contracts`. `game` must never import `questions` internals or `learning`. It receives questions through a small `QuestionProvider` interface.
- **Alternatives:** Separate repos (more overhead for one developer); single package (pillars blur together).
- **Advantages:** Enforced boundaries (lint rule on imports), shared types, one PR per feature.
- **Disadvantages:** Workspace tooling to learn.

## TD-003: Client stack

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Context:** The app is half game and half serious study tool: document library, question editor, math rendering and input, analytics, AI assistant chat. It must be mobile-first, and the owner already works in TypeScript/React (portfolio) and Flutter (Project 1000).
- **Decision:** TypeScript + React + Vite for the app shell. **Capacitor** packages it for Android and iOS; the same build ships as a PWA for the web and for quick testing.
- **Alternatives considered:**
  - *Flutter + embedded Unity:* best native UI, but 3D requires Unity-as-a-Library through community plugins that look aging (`flutter_unity_widget`; forks exist for Unity 6). Two engines, two languages, a fragile bridge.
  - *Unity for everything (UI Toolkit):* one runtime, but math rendering, rich text editing and document management are weak and slow to build in Unity.
  - *React Native / Expo:* native UI, but the 3D path (expo-gl or a WebView) is no better than Capacitor for our game.
- **Advantages:** One language end to end on the client; KaTeX/MathLive work natively; every screen and most game logic can be tested headless; web demo with no store review; fast iteration with Claude.
- **Disadvantages:** Runs in the system WebView, so performance varies by Android device (see TD-004 gate); store builds still need Android Studio/Xcode.
- **Consequences:** Approval of TD-003 and TD-004 go together. If the TD-004 gate fails, the app shell stays React and only the game package is replaced.

## TD-004: Game engine and performance gate

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Context:** The runner must feel like a real mobile game. The art direction is stylized, low-poly 3D, which is a modest rendering load. Research found production Three.js runners exist, but also reports of lower WebGL FPS inside Android WebViews than in Chrome.
- **Decision:** Build the runner with **Three.js** in `packages/game`, framework-free (plain TypeScript classes, no React inside the game loop). React only mounts the canvas and the overlay UI.
  **Phase 1 exit gate (must be measured, not assumed):**
  - On a mid-range Android phone (2022 or newer, e.g. a ~₱10–15k device) inside the Capacitor build: **p95 frame time ≤ 18 ms (≈55 fps)** over a 3-minute run at default quality, no WebGL context loss, input-to-lane-change latency ≤ 50 ms.
  - On a low-end device (≤4 GB RAM): ≥ 30 fps stable on the "low" quality preset.
  - Cold start to first run ≤ 5 s on the mid-range device.
  If the gate fails after reasonable optimisation (instancing, baked lighting, texture atlases, draw calls < 100), we switch `packages/game` to **Unity 6** (Personal licence, free under $200k revenue/funding). The game would then load as a Unity view inside the same Capacitor app or as a separate native activity. The `QuestionProvider` and `RunResult` contracts stay the same.
- **Alternatives:** Unity now (strongest mobile 3D; editor-centric workflow, weak app UI, harder to test headless and to build with Claude); Godot (free, improving mobile support, same UI weakness); Babylon.js (viable, heavier API); Unreal (rejected: oversized for a runner).
- **Advantages:** Lowest total complexity if the gate passes; the game is testable in Node (logic) and Playwright (rendering).
- **Disadvantages:** Real risk on low-end Android; we may pay a switching cost after Phase 1.
- **Consequences:** Phase 1 includes a device test the owner runs on their phone (Claude cannot run real-device tests).

## TD-005: Backend

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Context:** Needs auth, per-user private storage, a relational question bank, vector search, background job queues and sync. The owner has used Supabase before (bir-einvoice web version).
- **Decision:** **Supabase**: Postgres (question bank, progress), Auth, Storage (private buckets, signed URLs), Row Level Security on every table, `pgvector` for embeddings, Supabase Queues (`pgmq`) for processing jobs, Edge Functions for small server endpoints.
- **Alternatives:** Firebase (NoSQL fits relational question data poorly); self-hosted Postgres + custom API (more ops work); Convex/Neon (fine, but less integrated auth + storage + queues).
- **Advantages:** One service for most needs; RLS enforces "never expose one user's documents to another" in the database itself.
- **Disadvantages:** Free projects pause after a week idle; Pro is $25/month per organisation plus compute.
- **Consequences:** Development can start on the free tier. Moving to Pro before public testers is a cost decision for the owner.

## TD-006: Python document worker

- **Date:** 2026-11-29 · **Status:** Superseded by TD-020 for the MVP (2026-11-29)
- **Context:** The best document tools (PyMuPDF, Docling, MinerU, python-docx, python-pptx, SymPy, py-fsrs) are Python. Processing a full book takes minutes and must not run in the app or in a short-lived edge function.
- **Decision:** `services/worker`: a Python 3.12 process that pulls jobs from the Supabase queue, processes one chapter per job, writes results back, and can be retried per chapter. Hosted on a small container service (Render, Fly.io or Cloud Run; picked at Phase 3 by price). Runs locally in development.
- **Consequences:** Two languages in the repo (TS + Python). Shared data shapes come from JSON Schemas in `packages/contracts`, which generate both TS types and Pydantic models.

## TD-007: AI provider interface and default provider

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Context:** The spec requires replaceable providers. Different pipeline steps have different needs: structure detection, generation, validation, explanations, chat.
- **Decision:**
  - The worker talks to models only through an internal interface `LLMClient` with typed methods (`outline`, `extractConcepts`, `generateQuestions`, `verifyQuestion`, `explain`, `chat`). Each method takes JSON Schemas and returns validated objects. Provider adapters live in `services/worker/ai/providers/`.
  - Each pipeline stage has its own model setting in config, so the model per stage can change without code changes.
  - **Default provider: Anthropic Claude.** Reasons: PDF input with built-in **page-level citations** (matches our source-grounding requirement), structured outputs and strict tool schemas, 1M context, and the Batch API at 50% off for non-urgent book processing.
  - **Proposed default models** (the owner chooses; cost table in [AI_SYSTEM.md](AI_SYSTEM.md#7-costs)):
    - Generation and validation: Claude Opus 5.5 ($4/$20 per M tokens). Highest quality.
    - Cheaper options for the owner to consider: Sonnet 5.5 ($2/$10) for generation, Haiku 5.5 ($0.10/$0.50) for chunk classification and duplicate checks.
  - A second provider adapter (Gemini) is planned for vision/OCR comparison but not required for MVP.
- **Alternatives:** OpenAI or Gemini as the default (both viable; Gemini is strong on PDFs and vision); one fixed model everywhere (simpler, less flexible).
- **Consequences:** No API key is created and nothing is charged until the owner approves a provider and a monthly budget cap.

## TD-008: Retrieval

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** Chunks are stored with their full section path and page range. Retrieval is **hybrid**: pgvector similarity + Postgres full-text (`tsvector`) with rank fusion. It is filtered by reviewer and by chapter when known. Exact facts, numbers and formulas are validated against the **source text and deterministic code**, never only by vector similarity (spec 5.3). Embeddings come from a swappable provider; default proposal OpenAI `text-embedding-3-small` ($0.02/M tokens, batch $0.01) because Claude has no embeddings endpoint. A local open model is an alternative if we want zero cost.

## TD-009: OCR strategy

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** Per page:
  1. Use the PDF text layer when it exists and is clean (PyMuPDF).
  2. Otherwise use local layout/OCR (Docling; MinerU for formula-heavy pages).
  3. Hosted OCR only when local quality is low **and** the owner has enabled it: Mistral OCR ($4/1,000 pages) for general scans, Mathpix ($0.005/page) for math-heavy or handwritten pages.
  Every page gets an extraction-quality score. Pages below the threshold are listed by page number in the processing report ("Pages 14, 15 and 88 could not be read reliably").

## TD-010: Spaced repetition

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** FSRS via the official `ts-fsrs` library (FSRS-6, MIT). Each (user, question) pair has an FSRS card. Every answer from any mode (runner, practice, flashcards, mock exam) becomes a review log entry with a rating derived from correctness, time taken and hints used (mapping in [LEARNING_SYSTEM.md](LEARNING_SYSTEM.md)). The scheduler runs on the device (offline), and logs sync to the server. FSRS parameters use defaults until a user has enough history, then they are optimised per user.
- **Alternatives:** SM-2 (simpler, measurably worse); custom algorithm (no reason to).

## TD-011: Topic mastery

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** Mastery of a topic = the average **predicted recall today** (FSRS retrievability) over the topic's questions the user has seen, weighted by difficulty, with **coverage** (share of the topic's questions seen) shown next to it. A topic shows "Not enough data" until at least 5 attempts on at least 3 different questions, so one answer never decides mastery. Item difficulty starts from the generator's estimate and is calibrated later with an Elo-style update across all users of shared question sets (post-MVP).

## TD-012: Math

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** Math content is stored as **LaTeX**, plus MathJSON where we can compute it. **KaTeX** renders it, server-side where possible. **MathLive** is the input field, with a mobile virtual keyboard, for equation and fraction answers. **SymPy** in the worker checks numeric and symbolic answers: it re-computes the key, checks units and rounding, and checks algebraic equivalence. MathJax is the fallback renderer for LaTeX that KaTeX does not support.

## TD-013: Question pool gating

- **Date:** 2026-11-29 · **Status:** Accepted (product spec 6.4–6.5)
- **Decision:** A question enters active study pools only if its validation status is `validated` **and** it is `approved` by the user, **or** the reviewer setting "Use validated questions before I review them" is on. `needs_review`, `low_confidence` and `failed_validation` questions never enter pools.

## TD-014: Runner movement model

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** No physics engine. A kinematic controller with three lanes, timed lane-change curves, a parabolic jump and a timed slide with a smaller hitbox. Collision uses axis-aligned boxes. Simulation runs at a **fixed 60 Hz timestep**, and rendering interpolates. The world is generated from **seeded random chunks**, so a run can be replayed exactly (needed for tests, ghost runs and fair challenges).
- **Advantages:** Deterministic, tiny, fully unit-testable without a GPU.

## TD-015: Wrong answers do not end a run

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Context:** Academic knowledge and game skill must be measured separately (spec 3.3). Ending a run on a wrong answer would make people afraid to answer and mixes the two measures.
- **Decision:** Hitting obstacles ends runs. A wrong answer costs a **shield** or coins and shows the explanation; a correct answer gives coins, XP and short boosts. Academic results are recorded in the learning system no matter how the run ends.

## TD-016: Offline-first gameplay

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** Before a run starts, the learning package picks a **session pack** (questions plus explanations plus rendered math) from the local cache. During the run no network or AI call happens. Results queue locally and sync later. The device database is SQLite (Capacitor) or IndexedDB (web).

## TD-017: Art pipeline

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** Phase 1 uses primitives and free CC0 low-poly packs (e.g. Kenney, Quaternius; licence checked per pack). Later: generated meshes (Tripo for characters, because of its auto-rigging; Meshy for props) → Blender cleanup (retopology, decimation, atlas UVs, GLB) → Mixamo for humanoid rigs and animations. Higgsfield only for concept art, marketing images and video, because it produces no 3D. Every asset is recorded in `assets/ASSET_LOG.md` with its source, licence and the human edits made, which matters for copyright. **No subscriptions or paid credits without the owner's approval.**

## TD-018: Testing tools

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29)
- **Decision:** Vitest (TS units, including the headless game simulation), Playwright (web end-to-end, screenshots), pytest (worker), golden document fixtures in `services/worker/tests/fixtures/` (small PDFs/DOCX we write ourselves, with known expected outlines and questions). Details in [TESTING.md](TESTING.md).

## TD-019: Licence and visibility

- **Date:** 2026-11-29 · **Status:** Accepted (owner, 2026-11-29): option (b), all rights reserved
- **Context:** The repo was created private with an MIT licence (the owner's standard bootstrap). MIT lets anyone reuse the code if the repo is ever made public, which may not suit a commercial product.
- **Options:** (a) keep MIT; (b) switch to "All rights reserved" (proprietary) while the product is commercial; (c) keep the engine packages MIT and the app proprietary.
- **Recommendation:** (b) while the product direction is commercial; revisit if it becomes open source.

## TD-020: On-device document pipeline in TypeScript

- **Date:** 2026-11-29 · **Status:** Accepted · **Supersedes:** TD-006 for the MVP
- **Context:** During the build there was no server, no Docker and no AI API key on the development machine, and no Supabase project. A Python worker would have left the import feature unusable on the phone until hosting existed.
- **Decision:** `packages/reviewer` runs the whole pipeline in the app: PDF.js (PDF text layer), mammoth (DOCX, XML only), JSZip (PPTX slides and notes), Tesseract.js (OCR for images and scanned PDF pages, English + Filipino), outline detection, context-aware chunking, existing-question and answer-key extraction, a rule-based generator (definitions → term questions, cloze, numeric cloze, true/false), deterministic validation and de-duplication. AI generation is optional through `LlmClient` → the `supabase/functions/generate` proxy.
- **Alternatives:** Python worker (better parsers such as Docling/MinerU, SymPy; needs hosting); server-only pipeline (needs accounts and uploads).
- **Advantages:** Works offline on the phone today; documents never leave the device unless the owner sets an AI endpoint; one language.
- **Disadvantages:** Layout, table and formula extraction is weaker than Docling/MinerU; the rule-based generator makes simpler questions than an LLM; very large books are limited by phone memory.
- **Consequences:** The Python worker remains the upgrade path for heavy documents (Phase 6+). The `LlmClient` interface and question schema are unchanged, so a worker can be added without changing the app.

## TD-021: Deterministic math checks in TypeScript

- **Date:** 2026-11-29 · **Status:** Accepted · **Amends:** TD-012
- **Decision:** Numeric answers are checked with tolerance and rounding rules and a safe expression evaluator (`evaluateExpression`, no `eval`) that accepts fractions, powers, roots and MathLive output. Bundled math keys are recomputed independently in tests. SymPy symbolic checks move to the future Python worker. KaTeX renders; MathLive is the math keyboard.

## TD-022: Local-first storage

- **Date:** 2026-11-29 · **Status:** Accepted · **Amends:** TD-005
- **Decision:** All data lives in IndexedDB on the device (reviewers, questions, documents including the original file up to 40 MB for "view source", chunks, answer events, FSRS cards, runs, profile). Export (JSON) and delete-all are in Profile. `supabase/migrations` holds the cloud schema with RLS, ready for sync once the owner creates a Supabase project; sync code is not written yet.

## TD-023: Bundled reviewer content

- **Date:** 2026-11-29 · **Status:** Accepted
- **Context:** The owner asked for free reviewer material from GitHub and elsewhere. Search found no openly licensed Civil Service datasets except Mock Reviewer PH (github.com/carlodandan/mrph, MIT). Free PDF reviewers online are copyrighted (personal study only). Real CSC exam items are confidential and are not used.
- **Decision:** Vendor MRPH's 680 questions (9 coverage areas, English and Filipino) under `packages/content/vendor/mrph/` with its MIT licence and source commit, converted to our schema, structurally validated (failures rejected), attributed in the app, and labelled as unofficial practice questions. Add an original 41-question Math Starter set whose numeric keys are independently recomputed in tests.

## TD-024: Android build toolchain

- **Date:** 2026-11-29 · **Status:** Accepted
- **Decision:** Capacitor 8 requires JDK 21. A portable Temurin JDK 21 lives in `C:\Users\cedri\dev\jdk-21` and is used only for Gradle (`JAVA_HOME` set per build). The system JDK 17 is untouched.

## TD-025: Free AI providers with the user's own key

- **Date:** 2026-11-29 · **Status:** Accepted (owner asked "can't we use free APIs?")
- **Context:** Paid Claude generation needs a server and a budget. Several providers offer free tiers with OpenAI-compatible chat APIs. Research (RESEARCH §4.10): Groq's free tier does not train on or permanently keep inputs and offers zero data retention; OpenRouter `:free` models allow 20 requests/minute and 50/day (1,000/day after a one-time $10 top-up); Gemini's free tier may use requests for training.
- **Decision:** `OpenAiCompatibleClient` in `packages/reviewer` implements `LlmClient` for any OpenAI-compatible endpoint, with presets for Groq (default), OpenRouter and Gemini. JSON replies are requested and parsed tolerantly. Requests are paced under free-tier per-minute limits, and 429s are retried honouring `Retry-After`. The user pastes their own free key in Profile; it is stored only on the device, sent only to that provider, and left out of data exports. The Gemini preset shows a training warning. A "double-check each AI question" switch trades quota for the independent verification; with it off, AI questions are never auto-validated. The paid proxy (TD-007) stays available as "My own AI server".
- **Trade-off:** A key on the device is fine for the owner's personal use but must not ship in a public build. Public releases should use the proxy.

## TD-026: Runner-style shop

- **Date:** 2026-11-29 · **Status:** Accepted (owner: "like Subway Surfers, just changes skins, tools etc.")
- **Decision:** The genre's shop structure, with original items and names: characters and outfits (accent colour plus accessory: glasses, cap, headphones, hood, crown); boards ("tools") ridden for 30 s with a double-tap or B, which absorb one crash, with abilities (high jump, never stumble, quill magnet); power-up upgrades (magnet and double quills, 10 s → 25 s over 5 levels); consumables (board rides, head start shield, ×2 score booster); trails; worlds. Everything costs quills earned in play. There are no loot boxes or real money, and nothing touches questions, hints or mastery (spec 3.5).

## TD-027: Mastery after wrong answers

- **Date:** 2026-11-29 · **Status:** Accepted · **Amends:** TD-011
- **Context:** Screenshots showed 100% mastery next to 73% accuracy. FSRS rates recall near 100% right after any review, even a wrong one.
- **Decision:** A question's predicted recall counts toward topic mastery only while its latest answer is correct; otherwise it counts 0.

## TD-028: Visual overhaul on CC0 kits

- **Date:** 2026-11-29 · **Status:** Accepted (owner asked for a professional visual overhaul using free tools)
- **Context:** The game used primitive boxes. Tool check: Meshy and Tripo need the owner's account and give limited free exports with attribution; Hunyuan3D (10–29 GB VRAM) and TRELLIS.2 (~24 GB) can't run on this PC's 6 GB GPU; Mixamo needs an Adobe ID; Blender isn't installed. Kenney's kits are CC0, consistent in style, game-ready GLB, and include rigged characters with 25+ animations.
- **Decision:** Build the world from Kenney Fantasy Town Kit, Platformer Kit and Mini Characters through a glTF-Transform build step, and render with a new `WorldView` (lighting, sky, shadows, baked scenery, animation state machine, VFX, camera feel). `GameView` (procedural) stays as the offline fallback. Gameplay code and hitboxes are unchanged.
- **Consequences:** About 2.3 MB of assets (one character loaded at a time). The art direction and review log are in ART_DIRECTION.md. AI-generated custom assets can be added later through the same pipeline.

## TD-029: Game modes and audio

- **Date:** 2026-11-29 · **Status:** Accepted (owner asked for a second, temple-style mode, music, sound effects and audio settings)
- **Modes:** `RunSimulation` takes `mode: "city" | "temple"`, and `WorldView` takes the same mode for its scenery, palette and entity models. Temple mode adds junctions every 200–320 m on 40 m tile boundaries. A swipe toward the turn inside the 24 m window before a corner turns; missing it means falling (a crash). A sideswipe or a stumble on a wrong gate sets the chaser; a second one within 8 s means caught. Carts are left out of the temple track. The view rotates the content past each corner into a "bend" group and swings the world back after the turn, so the sim stays a straight line (determinism and hitboxes unchanged). New modes are added by extending `GameMode`, the track options and the view's per-mode builders; the city mode is untouched when `mode` is omitted.
- **Audio:** One `AudioContext`, unlocked on the first gesture, with master, music and SFX buses (smoothed gain ramps). Music for each slot loads `public/audio/music/<name>.mp3` and loops it from a decoded buffer (gapless). If the file is missing, a look-ahead generative sequencer plays an original song for that slot (no licensing questions). Tracks crossfade; cues duck the music. Sound effects are Kenney CC0 (Interface, Impact, RPG and Digital Audio packs), as OGG.
- **Trade-offs:** OGG isn't decoded by iOS Safari; Android and desktop browsers are fine. Convert to M4A/MP3 if iOS becomes a target. AI-generated music must be checked against the generator's licence before a public release (docs/AUDIO.md).
- **Animation:** Mixamo needs an Adobe account. The Kenney clips (sprint, jump, fall, crouch, sit, idle, die) are blended with procedural layers (takeoff stretch, landing squash, slide lean, air tilt, camera dip) instead.

## TD-030: World areas, lobby and layered music

- **Date:** 2026-11-30 · **Status:** Accepted (owner asked for a lobby with personality, changing environments, a readable Ruins path, bigger obstacles and music that builds)
- **Areas:** `view/sections.ts` defines three areas per mode (12 world stretches = 480 m each, repeating) with their own palettes. Tiles are built by (area, variant, kind) and cached; kinds are normal, gate (the first stretch of an area), approach-left/right (the stretch before a corner, its turn side cleared) and exit (after a corner, decoration starting past the corner square). One missing tile is built per frame ahead of time so new areas never stall the run. Sky, fog, lights and exposure blend across the gateway. Areas are view-only: the simulation, hitboxes and determinism are unchanged.
- **Ruins readability:** carved curbs, the drop beside the path, cleared openings, torch-lit arches at side passages, a carved wall straight ahead, and a camera lean toward the turn within 45 m. Junction spacing is 120–200 m (sim).
- **Obstacles:** `view/obstacles.ts` builds per-area looks within the existing bounds (jump < 0.9 m, slide gap > 1.1 m, blockers 2–3.3 m, about one lane wide).
- **New assets:** Kenney Castle, Pirate and Furniture kits (CC0) and more Nature Kit pieces, merged into `castle.glb`, `harbor.glb` and `lobby.glb`. Each screen loads only the kits it uses.
- **Lobby:** `view/lobby.ts` renders the rooftop hideout at up to ~40 fps and runs an activity scheduler (walk/face/animation/sit/effect steps) that never repeats the previous activity and always returns to idle; tapping the character triggers a wave.
- **Music:** `lib/music.ts` scores with five layers each; the level follows run distance, steps one layer per bar with two-bar fades, and eases back during questions. A compressor on the music bus prevents clipping. Measured offline: Ruins Run rises from −25 to −17 dB RMS and City from −27.5 to −20.6 dB, with peaks of 0.71 or less at default volume. Drop-in stems (`<name>-2.mp3` .. `-5.mp3`) are supported.
- **Trade-offs:** synthesised chants and choir are stylised rather than realistic; recorded or AI-generated stems will sound richer (docs/AUDIO.md has prompts). Mixamo-style mocap isn't used (needs an Adobe account); lobby activities use the kit's clips plus procedural motion.

## TD-031: Trains, pacing, countdown and louder music

- **Date:** 2026-11-30 · **Status:** Accepted (owner: "the long lane-blocking obstacles are important"; the town was too easy; the music too chill; wanted a start countdown and a livelier lobby UI)
- **Trains:** a new obstacle kind `train` with `len` (metres, centred on `z`), bounds 0–3.2 m (too tall to jump), town only. Collision, culling, revive clearing and moving (`vz`, wakes 40 m before the front) use the train's half length (`halfDepth`). Eight templates (side, tease, pair, switch, wall, maze, double, moving). Rules enforced by tests: at every point in a template one lane is free (`templateIsPassable`); every train keeps 6 m before and 10 m after it inside its chunk, so trains in neighbouring chunks never squeeze the only gap. The view builds trains per area (`view/trains.ts`).
- **Pacing:** tiers unlock at 300 m / 1 km; the town favours train templates (45%) and compresses chunks to 85% by ~2 km (`paceAt`), train lengths included. The autopilot fairness test now runs 2.5 km on 25 seeds and changes lanes in the air, like a player. Two old combos (funnel, stairs) were widened because a jump at top speed (~24 m) landed in the slide obstacle.
- **Countdown:** the run screen freezes the simulation and ignores input during a 3.75 s intro (tile reveal + banner, then 3/2/1); the world view's `introT` drives a camera arc that stays within the path's width. The music sits at level 0 until GO.
- **Music:** scores at 118/128 BPM, sub-bass, waveshaper saturation, a convolution hall on chants/brass/choir, a sidechain pump in the town, chants from level 2, and an impact on each step up. Bus: compressor (−20 dB, 3:1) → limiter (−1.5 dB). Measured offline at the 75% default: Ruins −12.5 → −9 dB RMS, town −14.4 → −11.2 dB, peaks ≤ 0.76 (about 8–12 dB louder than v0.5 with headroom kept). A first attempt with heavy makeup gain measured −6.5 dB and pinned the limiter; it was rejected as crushed. Chant and choir voice counts were reduced to keep phone CPU in check.
- **UI:** hand-drawn SVG icons (`components/GameIcon.tsx`) replace emoji; the lobby HUD and tab bar follow the owner's reference screenshots for structure and polish, with our own art and identity.

## TD-032: Density, curved world, tricks, question rotation

- **Date:** 2026-11-30 · **Status:** Accepted (owner: too many idle seconds, wanted Subway-Surfers-style perspective, tricks, a lively board, taller characters, a mode picker, safe areas, pause in the countdown, pricier upgrades, no question farming)
- **Density:** templates are trimmed to 6 m before their first and 8 m after their last obstacle (`trimOf`); seams between chunks keep 14 m between lane blockers and 16 m between jump/slide obstacles; walls can have a length. A gap test measures the longest obstacle-free stretch in seconds over 6 seeds × 2.5 km (town < 2.3 s, Ruins < 3.0 s).
- **Fairness:** `templateIsPassable` is now a reachability check (lanes are entered only while open); a test forbids a slide obstacle within 18 m after a required jump. The test autopilot changes lanes in the air, looks further ahead for long blockers and prefers lanes with room to react.
- **Curved world:** `view/curve.ts` patches each material's vertex shader (shared uniform, capped at 140 m): y −= k·z², x += b·z², with slow drifts of k and b for rises, dips and bends. Shadows and the sky stay flat. Visual only.
- **Tricks and riding:** chosen on jump/slide events and applied as rotations about the hips after the simulated pose; the board stance adjusts bones after the mixer. Proportions (longer legs) are re-applied after each mixer update only to freshly written values (the clips animate bone scale).
- **Questions:** `buildSession({ game: true, avoid })` randomises within priority groups and draws fresh items from the whole pool; the run remembers the last 3 runs' questions on the device; `SessionProvider` sets `rewardScale` (0.2 for questions answered correctly in the last 24 h), which the sim applies to coin rewards. The fallback pool is shuffled.

## TD-033: Audio rebuild, pose layer, launch and theme

- **Date:** 2026-12-01 · **Status:** Accepted (owner: audio sounded distorted and repetitive, a leg spun like a water wheel on the board, no loading screen, sound only after a tap, question panel blocked the lanes, other screens felt generic)
- **Audio:** the score's waveshaper saturation and low sawtooth bass/brass caused the buzzy tone; the new scores use sines/triangles/FM and filtered saws only in mid registers, a tone-shaping highpass and shelf, no distortion. A 64-bar form and 16-bar phrases replace 4-bar loops. Measured offline at the default volume: Ruins −21 → −13.4 dB RMS, town −19.4 → −15 dB, menu −15.8 dB, peaks ≤ 0.84. Effects: cleaner Kenney samples at natural pitch, a per-sound voice cap of 3, a coin throttle with a rising streak; Kenney Music Jingles (CC0) for cues.
- **Pose layer:** `proportionsFor` remembers what the mixer last wrote per bone and rebuilds pose = mixer value + shape + offsets each frame, so offsets never compound (the board leg offset used to accumulate when the idle clip didn't rewrite the leg). Hip swing is limited to ±0.85 rad.
- **Launch:** an inline splash in index.html, then a React splash until storage, fonts and lobby assets are ready (capped at 2.5 s). Browsers require a gesture for audio; the Android app disables `mediaPlaybackRequiresUserGesture`; on the web a "Tap for sound" chip shows until the context runs.
- **Gate panel:** compact, with "Got it" and auto-minimise after 3.5–7 s (by word count) to a letter chip that reopens on tap.
- **Theme:** `theme.css` restyles shared classes (card, btn, field, chip, overlay, headers) and `body[data-screen]` gives each section its own palette and motif.

## TD-034: Question deck, gate time, sampled soundtrack, stumbles

- **Date:** 2026-12-02 · **Status:** Accepted (owner and testers: predictable question sequences, too little time to answer, unpleasant music)
- **Why questions were predictable:** each run rebuilt a 40-item list from mostly the same inputs. Due cards always came first, leftovers were filled in a fixed order, a week-unseen topic always contributed its first question, and the topic interleave always took the biggest topic next. "Skip recent" switched itself off whenever fewer than 40 unseen questions remained, and it only remembered 3 runs. Gates only accepted ≤6-word choices, ≤28-word prompts and ≤9 s, so only 168 of 680 bundled questions could ever be gate questions.
- **Deck:** `packages/learning/src/deck.ts`. The deck is shuffled with crypto randomness and stored in localStorage per study set, shared by both modes. Each draw is a weighted pick among the next 6 cards that fit the encounter: last answer wrong ×2, answered right in the last 24 h ×0.5, same topic as the previous question ×0.3. A pass ends when nothing acceptable is left; on reshuffle the 30 most recent questions go into the second half. Wrong answers still return 5-10 questions later in the same run. Tests: `packages/learning/tests/deck.test.ts` (results in TESTING.md).
- **Gate time:** `gateAllowance` = 2.5 s + 0.35 s per prompt word (about 170 wpm) + 0.3 s per choice word + 1 s per choice, at least 6 s, ×1.25 for hard questions, ×1.5 for math, capped at 15 s for gates. The prompt distance went from 70 m to 95 m, with the whole stretch kept clear. The panel no longer auto-minimises.
- **Soundtrack:** the testers disliked the synthesised scores. Synthesis can't sound like real instruments, and its short loops felt like one repeating beat. The replacement is written scores played live on FluidR3_GM samples (CC BY 3.0). Every third semitone is kept (3.6 MB), and samples are trimmed and made mono when decoded to save memory. The arrangement escalates on phrase boundaries through six levels, with key lifts and a tempo push. Offline measurements decided the mix: a synth kick made the band under 150 Hz as loud as the whole mix, so the kick was shortened and a low shelf added (now −2.7 to −4 dB). Devices with 4 or fewer cores get a lighter arrangement. Recorded library tracks (Kevin MacLeod, CC BY) were tried but removed: they can't build with the run and added 27 MB.
- **Stumble:** a new `minor` entity (bounds 0-0.5 m) is placed in free spots well away from other actions. Hitting it sets the stumble timer: speed drops to 60% and recovers quadratically, and lane changes take 1.5× as long. The chaser comes close; a second minor trip or sideswipe while it's close is a catch. Wrong answers bring it close but never catch you.
