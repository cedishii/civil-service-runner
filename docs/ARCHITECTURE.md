# Architecture

**Status:** Accepted 2026-11-29 and largely built. Differences between this design and what was built are in "As built" below.

## As built (2026-11-29)

- **Document processing runs on the device** in `packages/reviewer` (TypeScript: PDF.js, mammoth, JSZip, Tesseract.js) instead of the Python worker in §4 (TD-020). The pipeline steps, statuses, per-chapter retry and report follow §4.1. There is no queue: processing runs while the import screen is open.
- **Storage is local-first** in IndexedDB (`apps/client/src/lib/store.ts`). Supabase (§6) exists as `supabase/migrations` with RLS, but sync is not written and nothing is deployed (TD-022).
- **AI** goes through `LlmClient`; the only adapter is `HttpLlmClient` → `supabase/functions/generate` (Claude, structured JSON output, budget cap). Without it, a rule-based generator runs (TD-020).
- **Math checks** are TypeScript (TD-021).
- Package boundaries in §1 are as designed and tested (the game package may import only `@app/contracts` and `three`).

## 1. The three pillars and how they connect

```mermaid
flowchart LR
  subgraph Device["Phone / browser (Capacitor + React)"]
    UI["App shell<br/>screens, reviewer UI, analytics"]
    GAME["packages/game<br/>3D runner (Three.js)"]
    LEARN["packages/learning<br/>FSRS, mastery, session builder"]
    Q["packages/questions<br/>schema, answer checking, math render"]
    LOCAL[("Local DB<br/>SQLite / IndexedDB")]
  end
  subgraph Cloud["Supabase"]
    AUTH["Auth"]
    PG[("Postgres<br/>+ pgvector + RLS")]
    ST[("Storage<br/>private buckets")]
    QUEUE["Queues (pgmq)"]
    EDGE["Edge Functions<br/>signed upload URLs, assistant"]
  end
  WORKER["services/worker (Python)<br/>parse · OCR · chunk · generate · validate"]
  LLM["AI providers<br/>via LLMClient interface"]
  OCR["Optional hosted OCR<br/>Mistral OCR / Mathpix"]

  UI --> LEARN --> Q
  UI --> GAME
  GAME -- "QuestionProvider (session pack)" --> LEARN
  GAME -- "RunResult + AnswerEvents" --> LEARN
  LEARN <--> LOCAL
  LOCAL <-- sync --> PG
  UI -- upload --> ST
  UI --> EDGE --> QUEUE
  QUEUE --> WORKER
  WORKER --> ST
  WORKER <--> PG
  WORKER --> LLM
  WORKER -. "if enabled" .-> OCR
  UI --> AUTH
```

**Boundary rules** (enforced by an import-lint rule):

| Package | May use | Must not know about |
|---|---|---|
| `game` | `contracts` | subjects, documents, AI, FSRS, Supabase |
| `learning` | `contracts`, `questions` | rendering, game internals, AI |
| `questions` | `contracts` | game, AI providers |
| `worker` | `contracts` (generated Pydantic) | game, client UI |
| `client` | everything above | provider API keys (never on device) |

The game only sees two contracts:

```ts
interface QuestionProvider {
  // Called by the game when it needs the next question for an encounter type.
  next(request: { encounter: EncounterKind; maxReadSeconds?: number }): GameQuestion | null;
}
interface GameQuestion {        // a render-ready view; no answer key inside for gates
  id: string; kind: QuestionType; prompt: RichText;
  choices?: RichText[];         // already shuffled
  timeAllowanceSec: number | null;   // null = untimed (run pauses)
  check(answer: AnswerInput): AnswerFeedback;  // closure from the learning package
}
// After the run:
interface RunResult { seed: string; distance: number; coins: number; collisions: number;
  durationMs: number; answers: AnswerEvent[]; }
```

This is the seam that lets us swap the game engine (TD-004 fallback) without touching the reviewer or learning code.

## 2. Client (`apps/client`)

- React + TypeScript + Vite; routing with React Router; state with Zustand for UI state and TanStack Query for server state.
- Packaged by Capacitor for Android/iOS and served as a PWA for the web.
- Screens: Home, Play, My Reviewers, Reviewer detail (outline, questions, approval, assistant), Progress, Profile (spec section 14).
- Local data: a session-pack cache, the FSRS state mirror, the pending-results queue.
- Math: KaTeX rendering, MathLive input (TD-012).
- No AI keys on the device. All AI calls go through the worker or Edge Functions.

## 3. Game engine (`packages/game`)

See [GAME_DESIGN.md](GAME_DESIGN.md) for the mechanics. Technical structure:

```
GameApp            owns the renderer, loop, lifecycle (start/pause/resume/dispose)
 ├─ Simulation     fixed 60 Hz, pure TS, no Three.js imports (unit-testable in Node)
 │   ├─ PlayerController   lanes, jump, slide, hitbox
 │   ├─ TrackGenerator     seeded chunk sequence, obstacle/coin/gate placement
 │   ├─ DifficultyCurve    speed and density over distance
 │   ├─ EncounterDirector  decides when question encounters appear
 │   └─ Scoring / Economy  coins, multipliers, shields
 ├─ View           Three.js scene, instanced meshes, camera rig, VFX (reads sim state, interpolates)
 ├─ Input          swipe, keyboard, on-screen buttons -> intents
 └─ Overlay bridge events to React for question cards and HUD
```

- Rendering budget (targets for TD-004's gate): < 100 draw calls, instanced obstacles and coins, one directional light + baked ambient, texture atlas ≤ 2048², no real-time shadows on "low".
- Quality presets: low / medium / high, chosen automatically from a short benchmark on first launch and adjustable in settings.

## 4. Reviewer engine (worker + questions package)

### 4.1 Processing pipeline

```mermaid
flowchart TD
  U["Upload (signed URL)"] --> V["1 Validate<br/>type sniff, size, page count, malware scan, encryption"]
  V --> M["2 Metadata<br/>title, author, pages, language"]
  M --> X["3 Text extraction per page<br/>PDF text layer / DOCX / PPTX"]
  X --> QA{"Page quality OK?"}
  QA -- no --> O["4 OCR + layout<br/>Docling → MinerU (formulas) → hosted OCR if enabled"]
  QA -- yes --> S
  O --> S["5 Structure<br/>headings, chapters, sections, tables, figures, formulas"]
  S --> OUT["6 Outline<br/>(LLM confirms/repairs heading tree)"]
  OUT --> CH["7 Context-aware chunks<br/>by section, never splitting definitions/tables/formulas"]
  CH --> CL["8 Classify content per chunk<br/>lesson · existing Q&A · answer key · example · noise"]
  CL --> EX["9a Extract existing questions<br/>(keep original wording)"]
  CL --> CO["9b Concept map per chapter<br/>definitions, facts, formulas, procedures"]
  CO --> GEN["10 Generate questions<br/>type chosen by content"]
  EX --> VAL
  GEN --> VAL["11 Validate<br/>source check · SymPy · ambiguity · explanation consistency · LLM verifier"]
  VAL --> DUP["12 Duplicate detection<br/>embedding + normalised text"]
  DUP --> BANK[("13 Question bank<br/>status: validated / needs_review / low_confidence / failed")]
  BANK --> REP["14 Processing report<br/>per chapter + unreadable pages listed"]
```

- **Job granularity:** one queue job per *chapter* (after the outline step). Each job has `pending → processing → completed | failed | needs_review`. A failed chapter is retried alone, with exponential backoff, at most 3 automatic attempts, then manual retry.
- **Idempotent and cached:** every step writes its output keyed by `(document_hash, step, step_version)`. Re-running a step that has not changed is a cache hit. Opening a reviewer never triggers generation.
- **Cross-chapter questions:** after all chapters finish, an optional "synthesis" job builds questions that combine concepts from linked sections (links come from the outline and from concept references).
- Details of prompts, models, validation and costs: [AI_SYSTEM.md](AI_SYSTEM.md).

### 4.2 Questions package

- The canonical question schema (JSON Schema in `contracts`, Pydantic + TS generated from it). See [DATA_MODELS.md](DATA_MODELS.md).
- Answer checking per type: exact choice, normalised text (case, accents, whitespace), accepted alternatives, numeric with tolerance and units, symbolic equivalence (precomputed by the worker as MathJSON where possible; otherwise the client accepts only the listed equivalent forms).
- Rendering helpers: rich text with inline LaTeX, code blocks with syntax highlighting, tables and images.

## 5. Learning intelligence (`packages/learning`)

See [LEARNING_SYSTEM.md](LEARNING_SYSTEM.md). In short: FSRS per question, topic mastery aggregated from it, a session builder that mixes *due reviews*, *weak topics* and *new material* with coverage rules, and analytics that keep game time and study time apart.

## 6. Backend (Supabase)

- **Auth:** email + Google sign-in; anonymous "try it" mode stored locally only.
- **Postgres:** all tables have `owner_id` and RLS policies `owner_id = auth.uid()`; shared question sets (post-MVP) use an explicit `shares` table.
- **Storage:** bucket `documents` (private; path `owner_id/reviewer_id/document_id/original.ext`), bucket `derived` (page images, extracted figures), served only through short-lived signed URLs.
- **Queues:** `document_jobs`, `chapter_jobs`, `generation_jobs`.
- **Edge Functions:** create upload URL, enqueue processing, the study-assistant proxy (streams the model response; checks quotas).
- **Sync:** the client pushes `answer_events` and pulls changed questions and FSRS state; on a conflict, the newest review log wins, because review logs are append-only and FSRS state can be recomputed from them.

## 7. AI infrastructure

- `LLMClient` interface with provider adapters (TD-007); every call has a JSON Schema for the output, a timeout, retry with backoff on 429/5xx, and a recorded `generation_metadata` (provider, model, prompt version, token usage, cost estimate).
- Non-urgent bulk work (whole-book generation) uses the provider's **batch** API (50% cheaper on Claude).
- Prompt caching for the stable parts (system prompt, schema, chapter context reused across several generation calls).
- Budget guard: per-user and global monthly token budgets in the database; jobs pause with status `needs_review` ("budget reached") instead of failing silently.

## 8. Security and privacy (summary)

Full list in [PRODUCT_REQUIREMENTS.md § Non-functional](PRODUCT_REQUIREMENTS.md#3-non-functional-requirements) and the root `CLAUDE.md`. Key points:

- RLS on every table; storage is private with signed URLs only.
- Uploads: allow-list of types by magic bytes, not extension; size cap (proposal: 100 MB, 1,500 pages); encrypted or password-protected PDFs rejected with a clear message; no macros executed (DOCX/PPTX parsed as XML only); a ClamAV scan in the worker; files are parsed in a sandboxed worker with memory/time limits.
- Secrets only in environment variables (`.env` ignored, `.env.example` committed); provider keys live only on the worker/edge.
- User deletion removes documents, derived files, chunks, embeddings and questions (hard delete, with a job that verifies nothing is left). Account deletion does the same for everything.
- Copyright: the app never displays or exports more than short quoted snippets of a source outside the user's own private reviewer; shared question sets (post-MVP) contain questions and short references, never the document.
- Google Play AI-content rule: an in-app "Report this question" button on every AI-generated item.

## 9. Deployment

| Piece | Where | Notes |
|---|---|---|
| Web/PWA | Vercel or Netlify static hosting | free tier is enough early |
| Android/iOS | Capacitor builds; Play internal testing first | iOS needs a Mac or a cloud build service |
| Supabase | Supabase Cloud (free → Pro $25/mo) | owner decision when to upgrade |
| Worker | Render / Fly.io / Cloud Run container | pick by price at Phase 3 |

## 10. Open questions

- Exact device models for the TD-004 performance gate (needs the owner's phone details).
- Whether the MVP needs accounts, or can start local-only with optional sign-in (proposal: local-first, sign-in needed for importing, because processing happens server-side).
