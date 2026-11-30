# Development Log

Significant sessions only, newest first.

## 2026-12-02: question deck, answer time, sampled soundtrack, stumbles and obstacle library (v0.9.0)

- Investigated the three recurring complaints at the source (see TD-034): question selection was rebuilt every run from the same inputs, with an avoid-list that switched itself off; gates were cut off by a self-minimising panel and an over-strict eligibility filter; the music was synthesis.
- Built a persistent shuffled deck with statistical tests, a reading-time gate allowance, and a sampled adaptive soundtrack measured offline per level. Added minor obstacles with stumble and recover, themed pursuers for both modes, a per-mode obstacle library, the camera pull-back, and the Neon City Run / The Lost Relic identities.

## 2026-12-01: audio rebuild, pose layer, launch, gate panel, theme (v0.8.0)

- Causes: saturation and low sawtooths made the music buzzy; 4-bar loops felt repetitive; pitched-down samples sounded dull; a pose offset compounded every frame on the board (the "water wheel" leg in the owner's clip); no splash; browsers block audio before a gesture.
- Rebuilt the scores (clean voices, song form), remapped effects, added recorded jingles, an accumulation-free pose layer with slimmer proportions, a launch splash with an audio unlock chip (autoplay allowed in the Android app), a compact gate panel with Got it and auto-minimise, a stronger curve, a 2.1 s pacing target and a themed design system across all screens.

## 2026-11-30 (night): density, barricades, rolling world, tricks (v0.7.0)

- Causes found: templates had 15–30 m of empty run-in/run-out, two coin-only chunks could follow each other, moving-obstacle chunks kept long empty run-ins, corner run-ups were empty; questions repeated because each run took the same top due/weak items in a fixed order and nothing remembered earlier runs.
- Fixed density with trimming, safe seams and filled run-ups; the fairness bot then found real traps (a wall-run that trapped one side, a jump-into-slide gauntlet, seam squeezes) which led to the reachability check and spacing rules.
- Barricades, curved world, steeper camera, lane tracks, gantries, ruins arches and flags, tricks, board stance, taller characters, scaled-up buildings, mode picker, safe areas, pause in the countdown, upgrade prices, question rotation, gate answer panel.

## 2026-11-30 (later): trains, intensity, countdown, game UI (v0.6.0)

- Music: rebuilt both scores for intensity; measured offline. A first mastering pass hit −6.5 dB RMS with the limiter pinned and flat levels, so it was rejected; the final mix is −12.5 → −9 dB (Ruins) and −14.4 → −11.2 dB (town) with peaks ≤ 0.76.
- Trains: sim kind with length, templates, pacing, view per area. The fairness autopilot (now 2.5 km, lane changes in the air) found real squeezes where chunks met, and two old combos that couldn't be dodged at top speed; template rules and spacing fixed them.
- Countdown with gated input and a camera arc; e2e test proves nothing moves before GO in both modes.
- Lobby UI rebuilt after the owner's references (resource bar, goal bar with chest, chapter title, labelled rails, START button, illustrated tabs, SVG icons). Town streets got a back row of buildings, props, bunting and a landmark.

## 2026-11-30: lobby, world areas, Ruins readability, building music (v0.5.0)

- Inspected: the home screen had no scene; each mode cycled a few variants of one 40 m stretch; the Ruins path was level with the surrounding ground with corners every 200–320 m; obstacles were small kit pieces; music was fixed loops.
- Built the area system (TD-030) with three areas per mode, gateways and palette blends; rewrote the Ruins scenery (causeway, halls, falls, corners); city docks and ramparts; per-area obstacles; living-world animation; new designed patterns; shorter corner spacing.
- Built the rooftop lobby with an activity scheduler and a game HUD; reworked Home.
- Built layered scores with warrior chants; measured them offline per level and per layer and rebalanced (upper layers were 10–16 dB too quiet); added a music-bus compressor.
- Visual QA (area, corner, gateway and lobby frames) fixed: thin cliff pieces leaving gaps, pale statues (tinted per area), hidden waterfalls, the black halls ceiling, a flat mantlet obstacle, lobby framing.

## 2026-11-29 (late night): Ruins Run mode, audio, movement feel (v0.4.0)

- Added the temple-style mode (TD-029): sim junctions, turning, falls, pursuers; Nature Kit scenery with procedural slab paths and rope bridges; corner rendering with a rotating bend group; mode picker on Play.
- Audio engine with buses, crossfades, cues, generated fallback music and Kenney CC0 sound effects; audio settings in Profile; docs/AUDIO.md with the owner's music prompts, export format and licence notes.
- Higher jump and feet-first slide with landing/slide feedback.
- Visual QA passes fixed the bridge (stretched kit model replaced with plank geometry), camera follow on jumps, pursuer placement, and raiders that looked like the player (tinted).
- Tests: 74 unit tests pass; new temple e2e test passes; city e2e unchanged.

## 2026-11-29 (night): visual overhaul (v0.3.0)

- Assessed the visuals, wrote ART_DIRECTION.md, checked the free tools (Kenney chosen; GPU too small for Hunyuan3D/TRELLIS; Meshy/Tripo/Mixamo need owner accounts).
- Built the asset pipeline and the new WorldView, scenery, VFX, character animation, HUD, loading screen and shop previews. Five screenshot review passes fixed the road, shadows, clouds, coins, planks, board and shop preview.
- Tests: 69 unit tests pass. End-to-end: runner (low preset), import and screens pass; screenshots regenerated.

## 2026-11-29 (evening): free AI, shop, performance, screenshots

- Added free AI providers with the user's own key (TD-025) and a runner-style shop with boards, upgrades and consumables (TD-026).
- Optimised: lazy-loaded heavy screens and bundled data (main bundle 1,005 → 590 KB), merged scenery, adaptive resolution, auto quality, texture leak fix. Added animated limbs.
- Screenshot review found and fixed a mastery bug (TD-027), a banner overlap and a missing swatch.
- 69 unit tests and 4 Playwright tests pass; APK rebuilt. The phone performance gate is still unmeasured.

## 2026-11-29 (later): Phases 1–5 built, most of 6–7

**Context:** the owner approved every Phase 0 recommendation and asked for all phases to be built without further questions, and for free reviewer material from GitHub and elsewhere.

**Completed**
- Phase 1: npm-workspace monorepo; deterministic runner simulation (fixed 60 Hz, seeded chunks, kinematic lanes/jump/slide, AABB collisions, sideswipe, carts, power-ups, revive); Three.js view with original placeholder art, cosmetics and trail; swipe/keyboard/on-screen input; frame-time stats for the TD-004 gate.
- Phase 2: shared contracts; `@app/questions` (8 answer types, gate fit, time allowances, structural validation, safe expression evaluator); `@app/learning` (ts-fsrs 6, grade mapping, mastery, session builder, session provider, error notebook, stats, study plans); bundled content.
- Reviewer content: searched GitHub and the web. The only openly licensed Civil Service question set found was Mock Reviewer PH (MIT, 680 questions); it is vendored with its licence and attributed. Free PDF reviewers online are copyrighted and were not bundled; real CSC items are confidential. Added 41 original Math Starter questions.
- Phase 3: on-device import pipeline (TD-020) for PDF, DOCX, PPTX, text and images, with OCR, outline, chunking, Q&A and answer-key extraction, rule-based generation, validation, dedupe, report and per-chapter retry; AI client + Supabase Edge Function proxy (Claude Opus 5.5, structured outputs, budget cap); Supabase schema with RLS.
- Phases 4–5: full React app (home, play, run flow, results, practice, flashcards, mistakes, mock exams, reviewers, question editor, source viewer, import, progress, profile, shop, achievements, study plan, assistant).
- Phase 6–7 parts: MathLive keyboard, PWA service worker, Capacitor Android debug APK (portable JDK 21, TD-024).

**Decisions:** TD-020 to TD-024 (on-device pipeline, TS math checks, local-first storage, bundled content, Android toolchain). TD-019 resolved as all rights reserved.

**Tests:** 60 unit tests, typecheck and 3 Playwright end-to-end tests pass (see TESTING.md).

**Issues / not done**
- The phone performance gate is not measured (owner's device needed).
- The AI proxy and the Supabase schema are not deployed (no project or key).
- Math OCR, accounts/sync, reminders, ghost runs, daily/friend challenges and final art are not built.

**Next steps:** phone gate → Supabase project and AI proxy → accounts and sync → art.

## 2026-11-29: Phase 0: bootstrap, research, architecture, documentation

**Completed**
- Repository created with the standard bootstrap: private GitHub repo `cedishii/civil-service-runner`, `main`, README, `.gitignore`, MIT licence.
- Online research: competitors (NotebookLM, StudyFetch, Quizlet, Anki, Knowt, RemNote, Duolingo, Kahoot!, Wayground, Brilliant, Gimkit/Blooket, Study Surfers and other quiz runners); learning science (retrieval practice, spacing, interleaving, feedback, seductive details, time pressure, FSRS, knowledge tracing, gamification, serious games, LLM question quality); engines (Unity, Godot, Unreal, Three.js/R3F, Babylon); packaging (Capacitor, React Native, Flutter+Unity); backend (Supabase); parsing/OCR (Docling, MinerU, Marker, Mistral OCR, Mathpix, LlamaParse); LLM and embedding prices; math (KaTeX, MathJax, MathLive, SymPy); asset tools (Higgsfield, Meshy, Tripo, Rodin, Mixamo); copyright, Google Play AI-content policy, the Philippine Data Privacy Act; Civil Service pass rates and coverage.
- Wrote the documentation foundation: CLAUDE.md, README, CHANGELOG and all docs in `docs/`.

**Important decisions** (all *Proposed*, waiting for approval): web-first TypeScript client with Capacitor (TD-003); Three.js game behind a real-device performance gate with Unity as the fallback (TD-004); Supabase (TD-005); Python worker (TD-006); provider-neutral AI with Claude as the default (TD-007); FSRS (TD-010); KaTeX/MathLive/SymPy (TD-012); wrong answers never end a run (TD-015).

**Issues / open points**
- Many competitor prices come from third-party pages and conflict; marked as "reported".
- Civil Service coverage not confirmed from csc.gov.ph itself.
- The licence (MIT) may not suit a commercial product (TD-019).

**Remaining work / next steps**
- Owner reviews [PLANNING_REPORT.md](PLANNING_REPORT.md) and approves or changes the decisions listed there.
- Then Phase 1, step 1 (see ROADMAP).
