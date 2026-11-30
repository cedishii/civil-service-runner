# Testing

Rule: **never report tests as passing unless they were actually run.** Results below are from the runs on 2026-11-29.

## How to run

```bash
npm install
npm test                 # Vitest: all package and client unit tests
npm run typecheck        # TypeScript strict, all packages
npm run build            # production web build (apps/client/dist)
npx playwright install chromium   # once
npx playwright test      # end-to-end on the production build (vite preview)
```

## Latest results (2026-11-29)

| Suite | Command | Result |
|---|---|---|
| Unit tests (7 files, 83 tests: fairness 2.5 km × 25 seeds, reachability, empty gap ≤ 2.1 s, question rotation) | `npx vitest run` | **83 passed** |
| Typecheck | `npx tsc -p tsconfig.json --noEmit` | **no errors** |
| End-to-end (runner, import, temple mode, screens, countdown gating, pause/resume/end during countdown) | `npx playwright test` | **passed** |
| Visual QA: tricks and board stance, mode picker | `ART_QA=1 npx playwright test art-tricks art-lobby` | **reviewed** |
| Visual QA: trains in each town area | `ART_QA=1 npx playwright test art-trains` | **reviewed** |
| Visual QA frames (both modes: jump apex, slide, corner, pursuers) | `ART_QA=1 npx playwright test art` | **reviewed** |
| Visual QA: every world area, corner and gateway in both modes; lobby activities | `ART_QA=1 npx playwright test art-sections art-lobby` | **reviewed** |
| Audio QA: offline render of each score across 5 intensity levels (loudness per level, peaks, WAV previews) | `ART_QA=1 npx playwright test audio-qa` | **Ruins −25→−17 dB, City −27.5→−20.6 dB, peaks ≤ 0.71** |
| Android debug build | `gradlew assembleDebug` (JDK 21) | **APK built** (8.8 MB, includes 3D assets and audio) |
| Phone performance gate (TD-004) | manual on a real phone | **not run yet** (needs the owner's device) |

## What is covered

| Area | Where | Highlights |
|---|---|---|
| Game simulation | `packages/game/tests` | determinism by seed; lane change timing; jump over low / slide under high / crash into walls; input buffering; shield; **autopilot survives 1.5 km on 25 seeds** (track fairness); gates slow time and are answered by lane; checkpoints pause; wrong answers don't end runs; pause/resume; revive once; package import boundaries |
| Questions | `packages/questions/tests` | number parsing (fractions, percent, pesos); answer checking per type incl. typo tolerance and rounding; time allowances; gate choice reduction; structural validation; pool gating; safe expression evaluator |
| Learning | `packages/learning/tests` | FSRS grade mapping and guess caps; scheduling and decay; mastery evidence threshold; session builder (weak first, coverage, 40% cap, interleaving, new users); session provider (gate fit, mistakes return); error notebook; streak with freeze day; study plan realism |
| Content | `packages/content/tests` | 680 community questions load with attribution, cover all 9 areas, every key is a real choice, <2% fail structure (rejected); **every Math Starter key recomputed independently** |
| Document pipeline | `packages/reviewer/tests` | golden fixtures generated in the test (pdf-lib, docx, JSZip): type sniffing; empty/broken/old-format rejection; **Scenario B** lesson PDF → chapters, page-correct sources, correct term keys, nothing auto-approved; **Scenario A** DOCX reviewer → word-for-word extraction, inline answers + answer key; PPTX slides; Markdown; classification; inline options and `1-B` keys; English and Filipino definitions; AI client path with blind verification lowering confidence on disagreement; fallback when AI fails |
| Rich text | `apps/client/tests` | multiplication asterisks survive, emphasis, HTML escaped, KaTeX renders |
| End-to-end | `apps/client/e2e` | home and bundled reviewers; a run reaches answer gates (screenshot) and checkpoints and records answers; results knowledge report; practice 10; progress; **import PDF → report → approve → view source page → practise**; mock exam, flashcards, assistant, study plan, profile, shop open without runtime errors |

## Not covered yet / known limits

- Real-device performance and touch feel (manual, owner).
- The AI proxy against the live Anthropic API (not deployed; the client side is tested with fakes).
- Scanned-PDF OCR in an automated test (Tesseract.js needs to download language data).
- Supabase migrations have not been applied to a database (no project yet).
- Large books (hundreds of pages) on low-memory phones: not measured.

## Known bugs

None open. Bugs found and fixed during the build: unfair cart/wall combination across chunks; mirrored lane direction on screen; Unicode minus collapsing distinct choices; topic cap impossible with two topics; paragraph merging of numbered questions (regex `\b` after punctuation); inline options not counted; Markdown italics eating `*` multiplication.
