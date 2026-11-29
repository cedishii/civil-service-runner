# Roadmap

**Current state (2026-11-29):** the owner approved all Phase 0 recommendations, and Phases 1–5 (the MVP) plus most of Phases 6 and 7 are built and tested. **Open blockers are owner actions** (phone performance test, Supabase project, AI key). See "Blockers" below.

## Changes from the original phase list (and why)

1. The Phase 1 prototype includes the device performance gate (TD-004).
2. Phase 2 adds practice mode, answer events and basic FSRS plus bundled content, so game and learning work without the AI pipeline.
3. Basic numeric math moves into Phases 2–3; math OCR stays in Phase 6.
4. **(Build-time change)** The document pipeline runs on the device in TypeScript instead of a hosted Python worker (TD-020), and data is local-first (TD-022), because no server, AI key or Supabase project existed yet.

## Phases

| Phase | Goal | Status | Notes |
|---|---|---|---|
| **0** Research & architecture | Decide what and how | **Done** | approved 2026-11-29 |
| **1** Runner prototype | Responsive runner | **Done; gate pending** | headless simulation, fairness autopilot on 25 seeds, Three.js view, swipe/keys/buttons, power-ups, revive, FPS meter. **The TD-004 phone test has not been run** (needs the owner's phone; APK is built) |
| **2** Question engine + practice | Questions everywhere without AI | **Done** | contracts, answer checking for 8 types, KaTeX, practice, flashcards, error notebook, FSRS, 680 community + 41 original questions |
| **3** Import + AI pipeline | Document → validated questions | **Done (on-device)** | PDF/DOCX/PPTX/TXT/MD/images, outline, chunking, Q&A + answer-key extraction, rule generator, validation, dedupe, report, per-chapter retry, source viewer. AI proxy written, **not deployed** |
| **4** Game integration | Questions in the run | **Done** | gates (slow motion), checkpoints, knowledge doors, gauntlets, guardians, rewards/penalties, results with knowledge report |
| **5** Learning system | Adapt and remember | **Done** | mastery with coverage + evidence threshold, session builder, progress, weak topics, study vs game time. **MVP acceptance workflow passes end to end in Playwright** |
| **6** Math & advanced docs | Harder material | **Partly done** | done: OCR for images/scanned pages, PPTX, MathLive keyboard, expression evaluator. Not done: math OCR (Mathpix), table/diagram understanding, Python worker with Docling/MinerU/SymPy |
| **7** Features & polish | Make it a product | **Partly done** | done: cosmetics shop (quills only), achievements, mock exams (CSE blueprints), study plans, assistant (offline retrieval; AI via proxy), PWA offline cache, Android APK. Not done: original character/world art beyond placeholders, reminders, ghost run, daily challenges, friend challenges, accounts/sync |

## Milestones

- **M0** Planning approved: done 2026-11-29.
- **M1** Performance gate decision: **waiting** for the phone test.
- **M2** Practice mode with bundled sets: done.
- **M3** First real document → validated question bank: done (PDF/DOCX/PPTX golden tests, in-app import e2e).
- **M4** MVP workflow: done (Playwright e2e: create reviewer → import PDF → report → approve → view source → run with questions → feedback → results → progress → mistakes).

## Blockers (owner actions)

| Item | Needed for | What to do |
|---|---|---|
| Phone performance test (TD-004) | confirming Three.js vs Unity | install `apps/client/android/app/build/outputs/apk/debug/app-debug.apk`, turn on Profile → "Show FPS", run 3 minutes, note fps/p95 |
| Supabase project | accounts, sync, AI proxy hosting | create a free project; then `supabase db push` and `supabase functions deploy generate --no-verify-jwt` |
| Anthropic API key + budget | AI-written questions and assistant answers | `supabase secrets set ANTHROPIC_API_KEY=... MONTHLY_BUDGET_USD=20`, then paste the function URL into Profile → AI generation |
| Play Console ($25 one-time) | publishing | when ready to publish |

## Next recommended tasks

1. Run the phone performance test and record the numbers in DEVELOPMENT_LOG.
2. Create the Supabase project and deploy the AI proxy; measure real generation cost on one textbook (AI_SYSTEM §7).
3. Accounts + sync to Supabase (F-70).
4. Original character model and environment art (Phase 7), then reminders and daily challenges.
