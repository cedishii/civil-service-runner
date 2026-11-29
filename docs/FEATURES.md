# Features

Complete feature inventory. Statuses: **Proposed** · **Planned** (approved, scheduled) · **In Progress** · **Implemented** · **Tested** · **Deprecated**.

The owner approved the MVP scope on 2026-11-29. Statuses are kept current with the code (last update 2026-11-29).

- **Tested** = covered by automated tests (Vitest unit tests and/or Playwright end-to-end tests) that were run and passed.
- **Implemented** = in the app and exercised manually or indirectly, without a dedicated test.

Notes on the as-built implementation:
- F-05: processing runs on the device per chapter with progress; failed chapters can be retried alone (no background queue: TD-020).
- F-08/F-09: the built-in rule generator works offline; AI generation and blind verification go through the optional proxy (TD-020). The proxy (`supabase/functions/generate`) is written but **not deployed** (no Supabase project or API key yet), so it is untested against the live API.
- F-14: OCR with Tesseract.js downloads language data on first use (needs internet once).
- F-15 (math OCR) is not done: scanned formulas come through as plain OCR text.
- F-53: deterministic numeric checks in TypeScript instead of SymPy (TD-021).
- F-60: offline mode shows cited passages; written answers need the AI proxy.
- F-70: accounts and cloud sync wait for a Supabase project (TD-022). Everything works locally without an account.

| ID | Feature | Pillar | MVP | Status | Phase | Requirements |
|---|---|---|---|---|---|---|
| F-01 | Reviewers (create, rename, archive, delete) | Reviewer | ✔ | Tested | 2 | FR-1 |
| F-02 | PDF import (text layer) | Reviewer | ✔ | Tested | 3 | FR-2 |
| F-03 | DOCX import | Reviewer | ✔ | Tested | 3 | FR-2 |
| F-04 | Chapter detection + outline | Reviewer | ✔ | Tested | 3 | FR-3 |
| F-05 | Background processing with per-chapter status and retry | Reviewer | ✔ | Implemented | 3 | FR-5 |
| F-06 | Processing report (unreadable pages listed) | Reviewer | ✔ | Tested | 3 | FR-6 |
| F-07 | Existing-question extraction (Scenario A) | Reviewer | ✔ | Tested | 3 | FR-4 |
| F-08 | Question generation from lessons (Scenario B/C) | Reviewer | ✔ | Tested | 3 | FR-4 |
| F-09 | Validation pipeline | Reviewer | ✔ | Tested | 2–3 | FR-12 |
| F-10 | Question management (approve, edit, delete, bulk, view source) | Reviewer | ✔ | Tested | 3 | FR-13 |
| F-11 | Question reporting | Reviewer | ✔ | Implemented | 3 | FR-13, NFR-26 |
| F-12 | Cost/time estimate + generation limits + budgets | Reviewer | ✔ | Implemented | 3 | FR-7 |
| F-13 | PPTX / TXT / Markdown import | Reviewer | | Tested | 6 | FR-2 |
| F-14 | Scanned PDF and image OCR | Reviewer | | Implemented | 6 | FR-2 |
| F-15 | Math OCR | Reviewer | | Planned | 6 | — |
| F-16 | Regeneration with instructions, change type/difficulty | Reviewer | | Implemented | 7 | FR-13 |
| F-20 | Runner core: lanes, jump, slide, obstacles, speed curve | Game | ✔ | Tested | 1 | FR-20 |
| F-21 | Quills, 2 power-ups (magnet, shield) | Game | ✔ | Tested | 1 | FR-20 |
| F-22 | Swipe / keyboard / on-screen controls | Game | ✔ | Tested | 1 | FR-21 |
| F-23 | Pause/resume, game over, revive, high score | Game | ✔ | Tested | 1 | FR-20 |
| F-24 | Answer gates | Game | ✔ | Tested | 4 | FR-22 |
| F-25 | Checkpoints (paused question cards) | Game | ✔ | Tested | 4 | FR-22, FR-23 |
| F-26 | Knowledge doors | Game | ✔ | Tested | 4 | FR-22 |
| F-27 | Gauntlet sections | Game | ? | Tested | 4/7 | FR-22 |
| F-28 | Guardian (boss) encounters | Game | ? | Tested | 4/7 | FR-22 |
| F-29 | Results screen: run score + knowledge report | Game/Learning | ✔ | Tested | 4 | W1 |
| F-30 | Mock exams (incl. Civil Service Professional/Subprofessional) | Learning | | Tested | 7 | — |
| F-31 | Daily/weekly challenges, survival, revision mode | Game | | Planned | 7+ | — |
| F-32 | Ghost run | Game | | Planned | 7+ | — |
| F-33 | Friend challenges | Game | | Planned | later | — |
| F-34 | Cosmetics shop, characters, trails, environments | Game | | Tested | 7 | — |
| F-35 | Achievements (game + learning tracks) | Game/Learning | | Implemented | 7 | — |
| F-40 | Answer events + FSRS scheduling | Learning | ✔ | Tested | 5 | FR-30 |
| F-41 | Topic mastery with coverage + evidence threshold | Learning | ✔ | Tested | 5 | FR-30, FR-32 |
| F-42 | Session builder (due / weak / new, coverage) | Learning | ✔ | Tested | 4–5 | FR-31 |
| F-43 | Progress screen | Learning | ✔ | Tested | 5 | FR-32 |
| F-44 | Error notebook | Learning | ✔ | Tested | 5 | FR-33 |
| F-45 | Practice mode (cards) | Learning | ✔ | Tested | 2 | FR-34 |
| F-46 | Study plans | Learning | | Tested | 7 | — |
| F-47 | Reminders | Learning | | Planned | 7 | — |
| F-48 | Flashcards | Learning | | Tested | 7 | — |
| F-50 | KaTeX math rendering | Questions | ✔ | Tested | 2 | NFR-31 |
| F-51 | Numeric answer input with tolerance | Questions | ✔ | Tested | 2 | FR-10 |
| F-52 | MathLive equation input | Questions | | Implemented | 6 | — |
| F-53 | SymPy answer validation | Reviewer | ✔ | Implemented | 2–3 | FR-12 |
| F-60 | AI study assistant (source-cited) | Reviewer | | Tested | 7 | — |
| F-61 | AI companion | Game | | Planned | later | — |
| F-70 | Accounts (email, Google) + sync | Platform | ✔ | Planned | 2–3 | NFR-11 |
| F-71 | Document and account deletion | Platform | ✔ | Implemented | 3 | NFR-23 |
| F-72 | Accessibility options (text size, reduced motion, calm mode) | Platform | ✔ | Implemented | 4 | NFR-30 |
| F-73 | Free AI providers with your own key (Groq, OpenRouter, Gemini, custom) | Reviewer | | Tested | 7 | TD-025 |
| F-74 | Boards (ride for 30 s, absorb a crash, abilities) | Game | | Tested | 7 | TD-026 |
| F-75 | Power-up upgrades and consumables (head start, score booster, board rides) | Game | | Tested | 7 | TD-026 |
| F-76 | Shop with 3D character preview, outfits and accessories | Game | | Tested | 7 | TD-026 |
| F-77 | Performance: lazy-loaded screens, merged scenery, adaptive resolution, auto quality | Platform | | Implemented | 7 | NFR-1, NFR-2 |
| F-78 | Visual overhaul: storybook town world, animated characters, lighting, VFX, new HUD, loading screen | Game | | Tested | 7 | TD-028 |
| F-79 | Ruins Run mode: corners to turn at, rope bridges, pursuers, own scenery and obstacles; mode picker | Game | | Tested | 7 | TD-029 |
| F-80 | Music: menu and per-mode themes, crossfades, defeat/victory cues, drop-in MP3 files with generated fallback | Game | | Implemented | 7 | TD-029 |
| F-81 | Sound effects for every action, speed-synced footsteps | Game | | Implemented | 7 | TD-029 |
| F-82 | Audio settings (master/music/effects volume, mute music/effects), saved | Platform | | Implemented | 7 | TD-029 |
| F-83 | Higher, weightier jump and a feet-first slide with landing/slide feedback | Game | | Tested | 7 | TD-029 |
| F-84 | 3D lobby (rooftop hideout) with character idle activities, tap to wave, game HUD | Game | | Tested | 7 | TD-030 |
| F-85 | World areas per mode with gateways and blended palettes (Market/Docks/Ramparts, Jungle/Halls/Falls) | Game | | Tested | 7 | TD-030 |
| F-86 | Readable Ruins path: curbs, drops, framed corners, camera lean, shorter straights | Game | | Tested | 7 | TD-030 |
| F-87 | Larger, detailed, per-area obstacles and new designed obstacle patterns | Game | | Tested | 7 | TD-030 |
| F-88 | Living world: torches, waterfalls, rivers, mist, flags, skyships, birds | Game | | Implemented | 7 | TD-030 |
| F-89 | Layered music that builds with the run (warrior chants in Ruins Run), stems support | Game | | Tested | 7 | TD-030 |
| F-90 | Long lane-blocking trains (3 area looks, moving trains) and train patterns | Game | | Tested | 7 | TD-031 |
| F-91 | Progressive town difficulty: earlier tiers, tighter spacing, fair combos | Game | | Tested | 7 | TD-031 |
| F-92 | Start sequence: tile reveal, area banner, 3-2-1-GO countdown, input gated | Game | | Tested | 7 | TD-031 |
| F-93 | Louder, more intense mastered music; SFX ducking | Game | | Tested | 7 | TD-031 |
| F-94 | Game-style lobby UI and illustrated tab bar with hand-drawn icons | Platform | | Tested | 7 | TD-031 |
| F-95 | Richer town streets: back row of buildings, kerbside props, bunting, landmark castle | Game | | Implemented | 7 | TD-031 |

## Details of MVP features

Behaviour, limits and dependencies for each feature are in the topic docs:

- Import, processing, generation, validation, costs: [AI_SYSTEM.md](AI_SYSTEM.md)
- Runner, encounters, economy: [GAME_DESIGN.md](GAME_DESIGN.md)
- FSRS, mastery, session builder, error notebook, plans: [LEARNING_SYSTEM.md](LEARNING_SYSTEM.md)
- Fields and tables: [DATA_MODELS.md](DATA_MODELS.md)
- Screens: [UI_UX.md](UI_UX.md)

When a feature's status changes, update this table **and** the topic doc in the same change.
