# Testing

Rule: **never report tests as passing unless they were actually run.** Results below are from the runs on 2026-12-02.

## How to run

```bash
npm install
npm test                 # Vitest: all package and client unit tests
npm run typecheck        # TypeScript strict, all packages
npm run build            # production web build (apps/client/dist)
npx playwright install chromium   # once
npx playwright test      # end-to-end on the production build (vite preview)
```

## Latest results (2026-12-02)

| Suite | Command | Result |
|---|---|---|
| Unit tests (8 files, 93 tests: fairness 2.5 km × 25 seeds, reachability, empty gap ≤ 2.1 s, stumble and catch, question deck statistics) | `npx vitest run` | **93 passed** |
| Question deck statistics (`packages/learning/tests/deck.test.ts`, 150 questions × 6 topics, 200 simulated runs of 10, a fresh deck per run as on a restart) | `npx vitest run deck` | **each question served 13-14 times (expected 13.3); no repeat inside a pass; 200 of 200 run openings different; no question pair beyond chance (max 3, 4 pairs seen 3× vs 2.7 expected); next-topic entropy 2.52 of 2.585 bits; same topic back-to-back 7.4% (chance 16.7%); 0 repeats across a restart; 0 of the last 30 in the next pass's first half** (`test-results/question-deck-stats.json`) |
| Gate eligibility on the bundled bank (680 questions) | measured with `gateChoices`/`gateAllowance` | **333 gate-eligible, 225 quick-fire eligible for Hard (prompt ≤ 16 words, answers ≤ 5); 7.1-15 s to answer, median 11.9 s** |
| Hearts, dash and quiz pace (v0.16) | `packages/game/tests/hearts.test.ts` | **9 tests**: 3 hearts, a crash costs one and the run goes on, the last ends it, revive gives 2, long trains shove you aside, caught and missed corners cost a heart, heart pickup; right answers heal, raise the multiplier and dash (smashing small obstacles); Easy < Normal < Hard question counts, Hard = quick gates only about every 6-13 s, never overlapping, obstacles between gates and a clear 35 m run-in |
| Humanoid runners (v0.17) | `packages/game/tests/humanoid.test.ts` | **6 tests**: skeleton detection (with name prefixes), every clip the game plays is generated, height and facing, poses read right (arms hang, sprint legs and bent elbows, salute and flex forearms up), the run's celebration is upper-body only, offsets never compound |
| Visual QA: runner collection (shop grid, previews with gestures, a humanoid in a run, lobby); per-clip contact sheets | `ART_QA=1 npx playwright test art-characters art-lobby` | **reviewed** |
| Visual QA: answer gate (billboard and signs, far/mid/close/through), pickups, auras, dash, hearts, hit | `ART_QA=1 npx playwright test art-gameplay` | **reviewed** |
| Typecheck | `npx tsc -p tsconfig.json --noEmit` | **no errors** |
| End-to-end (runner, import, temple mode, screens, countdown gating, pause during countdown, gate panel stays up until its gate) | `npx playwright test` | **9 passed** (gate question visible 27.9 s, closed only at its gate) |
| Visual QA: obstacle library, debris and pursuers in every area of both modes | `ART_QA=1 npx playwright test art-obstacles` | **reviewed** (found and fixed: city gantries/bunting crossing the raised camera, the guardian blocking the view) |
| Visual QA: tricks and board stance, mode picker | `ART_QA=1 npx playwright test art-tricks art-lobby` | **reviewed** |
| Visual QA: trains in each town area | `ART_QA=1 npx playwright test art-trains` | **reviewed** |
| Visual QA frames (both modes: jump apex, slide, corner, pursuers) | `ART_QA=1 npx playwright test art` | **reviewed** |
| Visual QA: every world area, corner and gateway in both modes; lobby activities | `ART_QA=1 npx playwright test art-sections art-lobby` | **reviewed** |
| Audio QA: full escalating run per mode (2 phrases per level, levels 0-5), WAVs to listen to | `ART_QA=1 npx playwright test audio-qa` | **City −25.3 → −19 dB, Ruins −24.8 → −18.8 dB, menu −28.6 dB; peaks ≤ 0.96; low band (< 150 Hz) −2.9 to −4.4 dB under the mix (was +0.5 dB: the kick swamped everything)** |
| Audio QA: per-level balance and render speed | `ART_QA=1 npx playwright test audio-perf` | **busiest level renders 3.6-4.3× faster than real time on one desktop core** |
| Android debug build | `gradlew assembleDebug` (JDK 21) | **APK built** (12.6 MB, includes 3D assets and 3.6 MB of instrument samples) |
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
