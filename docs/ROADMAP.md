# Roadmap

**Current phase:** Phase 0 complete (2026-11-29). **Waiting for the owner's approval** of the architecture and MVP scope before Phase 1 starts.

## Changes from the original phase list (and why)

The spec's proposal was: 0 Research → 1 Game prototype → 2 Question engine → 3 AI import → 4 Game integration → 5 Learning → 6 Math/advanced docs → 7 Polish. Research suggests three adjustments:

1. **The Phase 1 prototype includes the device performance gate** (TD-004), so the riskiest technical decision is settled before anything else is built on it.
2. **Phase 2 adds practice mode, answer events and basic FSRS, plus a small hand-written demo question set.** Game integration (Phase 4) and learning (Phase 5) can then be built and tested *without* depending on the AI pipeline. The demo set also becomes the test fixture.
3. **Basic numeric math (KaTeX + numeric answers + SymPy checks) moves into Phases 2–3**, because math is a foundational requirement. Only math **OCR** and advanced input stay in Phase 6.

## Phases

| Phase | Goal | Main deliverables | Exit criteria | Status |
|---|---|---|---|---|
| **0** Research & architecture | Decide what to build and how | research, architecture, data models, docs foundation | owner approval | **Done; awaiting approval** |
| **1** Foundations + runner prototype | A responsive runner on a real phone | pnpm monorepo, CI (lint, typecheck, tests), `packages/game` with headless simulation + Three.js view, placeholder art, controls, obstacles, quills, scoring, game over, Capacitor Android build | TD-004 gate measured on the owner's phone; simulation tests green | Not started |
| **2** Question engine + practice | Questions work everywhere without AI | `contracts` schemas, `packages/questions` (types, checking, KaTeX), practice mode, demo set (~60 original questions: Civil Service + math), answer events, basic FSRS | practice mode works offline with the demo set; checking tests per type | Not started |
| **3** Import + AI pipeline | PDF/DOCX → validated questions | Supabase project + RLS, upload, Python worker, extraction, outline, chunking, generation, validation, approval UI, processing report, cost tracking | owner's own test PDF/DOCX produce validated questions with correct source pages; per-chapter retry works | Not started |
| **4** Game integration | Questions inside the run | QuestionProvider, session packs, gates, checkpoints, knowledge doors, rewards/penalties, results screen | a full run with questions works offline; game/academic metrics separate | Not started |
| **5** Learning system | It adapts and remembers | mastery, session builder rules, progress screen, error notebook | **MVP acceptance criteria (spec §18) all pass end to end** | Not started |
| **6** Math & advanced docs | Harder material | scanned PDFs/OCR, math OCR, MathLive input, tables, images, PPTX | golden math documents extract within agreed accuracy | Not started |
| **7** Features & polish | Make it a product | original character + world art, cosmetics, achievements, flashcards, mock exams, study plans, assistant, more modes | per-feature acceptance | Not started |

## Milestones

- **M0** Planning approved (owner).
- **M1** Performance gate decision: keep Three.js or switch the game package to Unity.
- **M2** Practice mode with the demo set on the phone.
- **M3** First real document → validated question bank.
- **M4** MVP: the complete import → approve → run → feedback → progress → error notebook workflow.

## Blockers and dependencies

| Item | Needed for | Owner action |
|---|---|---|
| Approve TD-003/004/005 (stack) | Phase 1 | decide |
| Phone model(s) for the gate | Phase 1 exit | tell us the device; run the test build |
| Art theme approval | Phase 7 (placeholders until then) | decide |
| Supabase project | Phase 3 | create a free project (or let Claude guide it) |
| AI provider + monthly budget cap | Phase 3 | create API key with a spend limit; choose models |
| Licence decision (TD-019) | before any public release | decide |
| Civil Service coverage verified from csc.gov.ph | Civil Service demo/mock exam | Claude can research; the owner confirms |

## Completed work

- 2026-11-29: repository bootstrapped; Phase 0 research and documentation foundation written.

## Next recommended task

After approval: **Phase 1, step 1**: scaffold the monorepo (pnpm, TypeScript, Vite, Vitest, ESLint import-boundary rules, CI), then build `packages/game` simulation (lanes, jump, slide, collisions, seeded track) with unit tests before any rendering.
