# Data Models

**Status:** Proposed (2026-11-29). No migrations exist yet. Postgres (Supabase) is the system of record; the device keeps a partial copy (session packs, FSRS mirror, pending events).

Conventions: `uuid` primary keys (`id`), `owner_id uuid references auth.users` on every user-owned table, `created_at` / `updated_at timestamptz`, soft delete only where noted (`deleted_at`), and **Row Level Security on every table** (`owner_id = auth.uid()`).

## 1. Entity overview

```mermaid
erDiagram
  PROFILE ||--o{ REVIEWER : owns
  REVIEWER ||--o{ DOCUMENT : contains
  REVIEWER ||--o{ OUTLINE_NODE : "subject/chapter/section/topic tree"
  DOCUMENT ||--o{ DOCUMENT_PAGE : has
  DOCUMENT ||--o{ PROCESSING_JOB : "processed by"
  DOCUMENT ||--o{ CHUNK : "split into"
  OUTLINE_NODE ||--o{ CHUNK : "located in"
  OUTLINE_NODE ||--o{ CONCEPT : "teaches"
  CONCEPT ||--o{ QUESTION : "tested by"
  REVIEWER ||--o{ QUESTION : "question bank"
  QUESTION ||--o{ QUESTION_SOURCE : "cites"
  QUESTION ||--o{ VALIDATION_RESULT : "checked by"
  QUESTION ||--o{ QUESTION_REPORT : "reported in"
  QUESTION ||--o| FSRS_CARD : "scheduled as (per user)"
  QUESTION ||--o{ ANSWER_EVENT : "answered in"
  RUN ||--o{ ANSWER_EVENT : "includes"
  PROFILE ||--o{ RUN : plays
  PROFILE ||--o{ STUDY_PLAN : sets
  PROFILE ||--|| WALLET : has
  PROFILE ||--o{ INVENTORY_ITEM : owns
```

## 2. Tables

### Reviewer and documents

| Table | Key columns | Notes |
|---|---|---|
| `profiles` | id (= auth uid), display_name, level, xp, settings jsonb | settings: target retention, text size, reduced motion, "use validated before review" default |
| `reviewers` | id, owner_id, title, description, settings jsonb, archived_at | one per study goal ("Civil Service – Professional", "Data Structures") |
| `documents` | id, reviewer_id, owner_id, filename, mime_type, sha256, size_bytes, page_count, storage_path, status, extraction_summary jsonb | status: uploaded · validating · processing · completed · failed · needs_review |
| `document_pages` | document_id, page_no, extraction_method (text_layer/docling/mineru/mistral/mathpix), quality real, has_formulas, has_tables, image_path | unreadable pages = quality < 0.6 |
| `processing_jobs` | id, document_id, scope (document/chapter/synthesis), outline_node_id, step, status, attempts, last_error, cost_estimate_usd, started_at, finished_at | pending · processing · completed · failed · needs_review |
| `outline_nodes` | id, reviewer_id, document_id, parent_id, kind (subject/chapter/section/topic), title, order_index, page_start, page_end | topics are derived dynamically, never hardcoded |
| `chunks` | id, document_id, outline_node_id, text, context_header, page_start, page_end, element_ids jsonb, token_count, content_class (lesson/existing_qa/answer_key/example/noise), embedding vector(1536), tsv tsvector | hybrid search index on embedding + tsv |
| `concepts` | id, outline_node_id, kind (definition/fact/formula/procedure/comparison/cause_effect/example), label, statement, latex, importance smallint, source_chunk_ids uuid[] | output of the concept-map step |

### Question bank

| Table | Key columns | Notes |
|---|---|---|
| `questions` | see §3 | the canonical item |
| `question_sources` | question_id, chunk_id, page, quote, start_char, end_char | ≥ 1 per question (except user-written items) |
| `validation_results` | question_id, check (schema/source/math/blind/ambiguity/explanation/heuristics/duplicate), passed bool, score real, detail jsonb, validator_version | one row per check per validation run |
| `question_reports` | id, question_id, reporter_id, reason (wrong_answer/ambiguous/offensive/typo/other), note, status (open/resolved/dismissed) | creating a report sets `needs_review` and pulls the item from pools |
| `question_revisions` | question_id, version, snapshot jsonb, changed_by (user/ai), change_reason | full edit history |

### Learning

| Table | Key columns | Notes |
|---|---|---|
| `fsrs_cards` | owner_id, question_id, due, stability, difficulty, elapsed_days, scheduled_days, reps, lapses, state, last_review | PK (owner_id, question_id) |
| `answer_events` | id, owner_id, question_id, topic_id, mode, encounter_kind, run_id, correct, given_answer jsonb, response_ms, time_allowance_ms, hints_used, rating, answered_at, client_event_id | append-only; `client_event_id` makes offline sync idempotent |
| `topic_mastery` | owner_id, outline_node_id, mastery real, coverage real, attempts, distinct_questions, updated_at | recomputed from events + FSRS (materialised) |
| `study_plans` | id, owner_id, reviewer_id, exam_date, daily_minutes, days_per_week, target_node_ids uuid[], target_retention, plan jsonb, warnings jsonb | |

### Game

| Table | Key columns | Notes |
|---|---|---|
| `runs` | id, owner_id, reviewer_id, seed, started_at, duration_ms, distance_m, quills, score, collisions, game_version, client_run_id | gameplay only; academic data lives in `answer_events` |
| `wallets` | owner_id, quills, lifetime_quills | |
| `inventory_items` | owner_id, item_id, acquired_at, equipped bool | cosmetics only |
| `achievements` | owner_id, achievement_id, unlocked_at, track (game/learning) | |
| `catalog_items` | id, kind (character/skin/trail/environment/powerup), price_quills, asset_ref | static, read-only |

### Operations

| Table | Key columns | Notes |
|---|---|---|
| `ai_usage` | id, owner_id, job_id, provider, model, stage, input_tokens, output_tokens, cached_tokens, batch bool, cost_usd, created_at | powers budgets and the cost dashboard |
| `budgets` | scope (global/user), owner_id, month, limit_usd, spent_usd | jobs wait when the limit is reached |

## 3. Question schema

The canonical JSON Schema lives in `packages/contracts/schemas/question.schema.json`; TS types and Pydantic models are generated from it.

```jsonc
{
  "id": "uuid",
  "reviewer_id": "uuid",
  "outline": { "subject_id": "uuid", "chapter_id": "uuid", "topic_id": "uuid" },
  "concept_id": "uuid | null",
  "type": "mcq_single | mcq_multi | true_false | fill_blank | identification | matching | short_answer | numeric | formula | scenario | analytical | ordering | code_interpretation | code_output",
  "difficulty": 1,                 // 1–5, defined per level in AI_SYSTEM.md
  "cognitive_level": "remember | understand | apply | analyze",
  "prompt": { "text": "Markdown with $inline$ and $$display$$ LaTeX", "media": [] },
  "choices": [ { "id": "a", "text": "…" } ],            // mcq/true_false/matching/ordering
  "answer": {                                            // shape depends on type
    "choice_ids": ["b"],                                 // mcq
    "text_accepted": ["photosynthesis"],                 // identification/fill_blank
    "numeric": { "value": 0.25, "tolerance": 0.005, "unit": null, "decimals": 2 },
    "latex": "\\frac{1}{4}", "mathjson": ["Divide", 1, 4],
    "pairs": [["1","c"]], "order": ["c","a","b"]
  },
  "explanation": "Why the key is right, why the top distractor is wrong. Cites the source.",
  "solution_steps": ["…"],                               // optional, math/procedures
  "solution_program": "sympy code string | null",       // deterministic check (worker only)
  "requires_external_knowledge": false,
  "external_knowledge_note": null,
  "origin": "extracted | generated | user",              // extracted = from the user's material, original wording
  "sources": [ { "chunk_id": "uuid", "page": 47, "section": "3.2", "quote": "…" } ],
  "validation_status": "validated | needs_review | low_confidence | failed_validation",
  "confidence": 0.93,
  "approval_status": "unreviewed | approved | rejected",
  "game_fit": { "gate_eligible": true, "est_read_seconds": 5.5 },
  "generation": { "provider": "anthropic", "model": "…", "prompt_version": "generate_mcq.v3",
                  "created_at": "…", "input_tokens": 0, "output_tokens": 0 },
  "version": 3
}
```

Validation rules enforced in the schema and the database:

- `mcq_single`: 3–5 choices, exactly 1 key. `mcq_multi`: ≥ 2 keys. `true_false`: choices fixed `["true","false"]`.
- `numeric`: `answer.numeric.value` required; `solution_program` required for generated items.
- `origin = generated` → at least one `sources` entry.
- `game_fit.gate_eligible` is computed, not generated: true only for T/F or MCQ with ≤ 3 choices of ≤ 6 words each, with no display math.
- Active pool membership is computed: `validation_status = validated AND (approval_status = approved OR reviewer.settings.use_validated_unreviewed)`.

## 4. Device-side models

- `session_packs`: id, created_at, items (question render data + answer checkers + explanations), expires_at.
- `pending_events`: answer events and runs waiting to sync (keyed by `client_event_id` / `client_run_id`).
- `fsrs_mirror`: the user's cards for the active reviewers.

## 5. Deletion

Deleting a document deletes: the storage object, derived page images, `document_pages`, `chunks` (and embeddings), `concepts`, and the questions whose only sources were that document (questions with other sources lose that source). The user's answer events for deleted questions are anonymised to keep aggregate statistics, or deleted if the user chooses "delete all my data". Account deletion removes everything owned by the user, including storage.
