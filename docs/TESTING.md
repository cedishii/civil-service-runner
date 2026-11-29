# Testing

**Status:** Strategy proposed (2026-11-29). No tests exist yet because no code exists yet.

Rule: **never report tests as passing unless they were actually run.** Reports quote the command and the result.

## 1. Layers

| Layer | Tool | What | Where |
|---|---|---|---|
| Unit (TS) | Vitest | question checking per type, FSRS rating mapping, mastery maths, session builder rules, economy, contracts | `packages/*/tests` |
| Game simulation | Vitest (Node, no GPU) | lane changes, jump/slide timings, collisions, seeded track always passable, difficulty curve, encounter director, pause/resume determinism | `packages/game/tests` |
| Rendering smoke | Playwright (headless Chromium, WebGL via SwiftShader) | canvas starts, no WebGL errors, screenshot comparisons of the start scene | `apps/client/e2e` |
| UI end-to-end | Playwright | MVP workflow W1 with a mocked backend; practice mode; error notebook | `apps/client/e2e` |
| Worker unit | pytest | extraction per format, chunking rules, outline building, schema validation, SymPy checks, duplicate detection | `services/worker/tests` |
| Worker pipeline | pytest + golden fixtures | full pipeline on small documents **we write ourselves**, with recorded AI responses (no live AI calls in CI) | `services/worker/tests/golden` |
| AI quality (manual, costs money) | script + spreadsheet report | live generation on the golden set; measure validated-rate, verifier agreement, human spot-check accuracy | run only with the owner's OK |
| Database | pgTAP or SQL tests | RLS: user A can never read user B's rows or files | `supabase/tests` |
| Performance | real device + Chrome remote debugging / in-app FPS logger | TD-004 gate: frame-time percentiles, memory, cold start | manual, documented results |
| Regression | all of the above in CI on every push | | GitHub Actions |

## 2. Golden documents

Small, original test documents with known answers:

- `lesson_plain.pdf`: two chapters of text, definitions, one table (Scenario B).
- `reviewer_existing.docx`: numbered MCQs with an answer key at the end (Scenario A).
- `mixed.pdf`: lesson + examples + exercises + answer key (Scenario C).
- `math_basic.pdf`: fractions, exponents, quadratic equations, a probability word problem.
- `scanned_page.pdf`: a page image without a text layer (expects an "unreadable / OCR needed" report until Phase 6).
- `broken.pdf`, `encrypted.pdf`, `wrong_extension.docx`: must be rejected cleanly.

Each has an `expected.json`: outline, number of extracted questions, required source pages, pages expected to be flagged.

## 3. AI output tests

- Recorded responses (fixtures) make the pipeline deterministic in CI.
- Validators are tested with hand-made bad questions: two correct answers, a wrong key, an unsupported fact, a wrong calculation, an explanation contradicting the key, near-duplicates. Each must be caught by the intended check.

## 4. Game feel checklist (manual, each Phase 1/4 build)

Lane change feels instant; no missed swipes; jump/slide readable; no unfair obstacle combos in 20 runs; question text readable on a 360-px screen; slow-motion transition not nauseating; pause/resume exact.

## 5. Known bugs

None yet (no code).
