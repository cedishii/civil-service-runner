# Features

Complete feature inventory. Statuses: **Proposed** · **Planned** (approved, scheduled) · **In Progress** · **Implemented** · **Tested** · **Deprecated**.

As of 2026-11-29, **no feature is implemented**. Everything is Proposed until the owner approves the MVP scope.

| ID | Feature | Pillar | MVP | Status | Phase | Requirements |
|---|---|---|---|---|---|---|
| F-01 | Reviewers (create, rename, archive, delete) | Reviewer | ✔ | Proposed | 2 | FR-1 |
| F-02 | PDF import (text layer) | Reviewer | ✔ | Proposed | 3 | FR-2 |
| F-03 | DOCX import | Reviewer | ✔ | Proposed | 3 | FR-2 |
| F-04 | Chapter detection + outline | Reviewer | ✔ | Proposed | 3 | FR-3 |
| F-05 | Background processing with per-chapter status and retry | Reviewer | ✔ | Proposed | 3 | FR-5 |
| F-06 | Processing report (unreadable pages listed) | Reviewer | ✔ | Proposed | 3 | FR-6 |
| F-07 | Existing-question extraction (Scenario A) | Reviewer | ✔ | Proposed | 3 | FR-4 |
| F-08 | Question generation from lessons (Scenario B/C) | Reviewer | ✔ | Proposed | 3 | FR-4 |
| F-09 | Validation pipeline | Reviewer | ✔ | Proposed | 2–3 | FR-12 |
| F-10 | Question management (approve, edit, delete, bulk, view source) | Reviewer | ✔ | Proposed | 3 | FR-13 |
| F-11 | Question reporting | Reviewer | ✔ | Proposed | 3 | FR-13, NFR-26 |
| F-12 | Cost/time estimate + generation limits + budgets | Reviewer | ✔ | Proposed | 3 | FR-7 |
| F-13 | PPTX / TXT / Markdown import | Reviewer | | Proposed | 6 | FR-2 |
| F-14 | Scanned PDF and image OCR | Reviewer | | Proposed | 6 | FR-2 |
| F-15 | Math OCR | Reviewer | | Proposed | 6 | — |
| F-16 | Regeneration with instructions, change type/difficulty | Reviewer | | Proposed | 7 | FR-13 |
| F-20 | Runner core: lanes, jump, slide, obstacles, speed curve | Game | ✔ | Proposed | 1 | FR-20 |
| F-21 | Quills, 2 power-ups (magnet, shield) | Game | ✔ | Proposed | 1 | FR-20 |
| F-22 | Swipe / keyboard / on-screen controls | Game | ✔ | Proposed | 1 | FR-21 |
| F-23 | Pause/resume, game over, revive, high score | Game | ✔ | Proposed | 1 | FR-20 |
| F-24 | Answer gates | Game | ✔ | Proposed | 4 | FR-22 |
| F-25 | Checkpoints (paused question cards) | Game | ✔ | Proposed | 4 | FR-22, FR-23 |
| F-26 | Knowledge doors | Game | ✔ | Proposed | 4 | FR-22 |
| F-27 | Gauntlet sections | Game | ? | Proposed | 4/7 | FR-22 |
| F-28 | Guardian (boss) encounters | Game | ? | Proposed | 4/7 | FR-22 |
| F-29 | Results screen: run score + knowledge report | Game/Learning | ✔ | Proposed | 4 | W1 |
| F-30 | Mock exams (incl. Civil Service Professional/Subprofessional) | Learning | | Proposed | 7 | — |
| F-31 | Daily/weekly challenges, survival, revision mode | Game | | Proposed | 7+ | — |
| F-32 | Ghost run | Game | | Proposed | 7+ | — |
| F-33 | Friend challenges | Game | | Proposed | later | — |
| F-34 | Cosmetics shop, characters, trails, environments | Game | | Proposed | 7 | — |
| F-35 | Achievements (game + learning tracks) | Game/Learning | | Proposed | 7 | — |
| F-40 | Answer events + FSRS scheduling | Learning | ✔ | Proposed | 5 | FR-30 |
| F-41 | Topic mastery with coverage + evidence threshold | Learning | ✔ | Proposed | 5 | FR-30, FR-32 |
| F-42 | Session builder (due / weak / new, coverage) | Learning | ✔ | Proposed | 4–5 | FR-31 |
| F-43 | Progress screen | Learning | ✔ | Proposed | 5 | FR-32 |
| F-44 | Error notebook | Learning | ✔ | Proposed | 5 | FR-33 |
| F-45 | Practice mode (cards) | Learning | ✔ | Proposed | 2 | FR-34 |
| F-46 | Study plans | Learning | | Proposed | 7 | — |
| F-47 | Reminders | Learning | | Proposed | 7 | — |
| F-48 | Flashcards | Learning | | Proposed | 7 | — |
| F-50 | KaTeX math rendering | Questions | ✔ | Proposed | 2 | NFR-31 |
| F-51 | Numeric answer input with tolerance | Questions | ✔ | Proposed | 2 | FR-10 |
| F-52 | MathLive equation input | Questions | | Proposed | 6 | — |
| F-53 | SymPy answer validation | Reviewer | ✔ | Proposed | 2–3 | FR-12 |
| F-60 | AI study assistant (source-cited) | Reviewer | | Proposed | 7 | — |
| F-61 | AI companion | Game | | Proposed | later | — |
| F-70 | Accounts (email, Google) + sync | Platform | ✔ | Proposed | 2–3 | NFR-11 |
| F-71 | Document and account deletion | Platform | ✔ | Proposed | 3 | NFR-23 |
| F-72 | Accessibility options (text size, reduced motion, calm mode) | Platform | ✔ | Proposed | 4 | NFR-30 |

## Details of MVP features

Behaviour, limits and dependencies for each feature are in the topic docs:

- Import, processing, generation, validation, costs: [AI_SYSTEM.md](AI_SYSTEM.md)
- Runner, encounters, economy: [GAME_DESIGN.md](GAME_DESIGN.md)
- FSRS, mastery, session builder, error notebook, plans: [LEARNING_SYSTEM.md](LEARNING_SYSTEM.md)
- Fields and tables: [DATA_MODELS.md](DATA_MODELS.md)
- Screens: [UI_UX.md](UI_UX.md)

When a feature's status changes, update this table **and** the topic doc in the same change.
