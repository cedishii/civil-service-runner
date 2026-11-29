# AI System

**Status:** Approved 2026-11-29. **As built:** extraction, chunking, Q&A extraction, the rule-based generator, deterministic validation (checks 1, 2, 3, 7, 8) and dedupe run on the device (`packages/reviewer`, TD-020). AI generation and the blind verifier (checks 4–6) run through `supabase/functions/generate` (Claude Opus 5.5, structured outputs, server-side refusal fallback, monthly budget cap from `MONTHLY_BUDGET_USD`). The function is written but **not deployed**, and the costs in §7 are still estimates. Embeddings and hybrid vector search are not built; the assistant uses on-device keyword (BM25-style) retrieval.

The AI system turns imported material into a **source-grounded, validated question bank**. It runs only in the background worker. It is never called during gameplay and never every time a reviewer opens.

## 0. Free option (as built, TD-025)

Profile → AI questions → **Free AI key**: Groq (default; no training on your data), OpenRouter free models, Gemini (may train on free-tier data), or any OpenAI-compatible API. The key stays on the device. Requests are paced for free limits; when a limit is hit, the import falls back to the built-in generator and says so. **Cost: $0.**

## 1. Providers and models

| Need | Proposed default | Alternatives | Why |
|---|---|---|---|
| Outline repair, concept maps, question generation | Claude (model chosen per stage, see §7) | Gemini, OpenAI | Native PDF input with page citations, structured outputs, Batch API (−50%) |
| Independent verification | Claude, separate call with no access to the generator's reasoning | A different provider for diversity | Catches the generator's own blind spots |
| Chunk classification, duplicate tie-breaks | Small/cheap model (owner choice) | Rules only | High volume, simple task |
| Embeddings | OpenAI `text-embedding-3-small` ($0.02/M) | Voyage, local open model | Claude has no embeddings endpoint |
| Layout + OCR | Local: PyMuPDF, Docling, MinerU | Mistral OCR ($4/1k pages), Mathpix ($0.005/page), LlamaParse | Local is free and private; hosted only when needed and approved |
| Math checking | **SymPy (deterministic)** | — | Numbers are never trusted to an LLM alone |

All of it goes through `LLMClient` / `OcrClient` / `Embedder` interfaces, so a provider change is a config change plus an adapter. The question bank does not change.

## 2. Document extraction

Order per page (TD-009):

1. **Born-digital PDF:** PyMuPDF text + font sizes + positions; tables via Docling.
2. **DOCX / PPTX:** python-docx / python-pptx (XML only, macros never run); slide notes included.
3. **TXT / Markdown:** read directly; headings detected from Markdown or patterns.
4. **Images / scanned pages:** Docling OCR; MinerU for pages with formulas; hosted OCR if local confidence is low **and** enabled.
5. **Existing question banks** (any of the above): detected by the classifier (numbered items, A–D choices, "Answer:" lines, answer-key pages).

Every page gets `extraction_quality` (0–1) from: OCR confidence, ratio of dictionary words, garbled-character rate, and whether formulas or tables were detected but not parsed. Pages below 0.6 are listed by number in the processing report, and their content is marked `unverified_extraction`.

What we keep per element: text, the page number, the bounding box (for "show me the source"), the element type (heading, paragraph, list, table, figure, formula, caption, code) and its section path (`Ch 3 > 3.2 Probability > Conditional probability`).

## 3. Context-aware chunking

- Chunk boundaries follow the **section tree**, never a fixed character count alone. Target 400–1,200 tokens.
- Never split: a definition from its term; a table (a big table is chunked by row groups with the header repeated); a formula from the sentence that introduces it; a worked example from its solution; code from its explanation.
- Each chunk carries a **context header**: document title, section path, and the definitions referenced in it that were introduced earlier ("carry-forward definitions").
- Chunks keep `page_start`, `page_end` and element IDs, so any citation can be traced back to the exact place.

## 4. Retrieval (RAG)

Used for: generating questions (pull related sections), validating answers (pull the supporting text), the study assistant, summaries.

- **Hybrid search:** pgvector cosine + Postgres full-text, combined with reciprocal rank fusion; filtered by reviewer, optionally by chapter.
- **Exact matching for facts:** numbers, dates, names and formulas are checked by string/number matching against the source text and by SymPy, not by embedding similarity.
- Every retrieved passage carries page and section, so answers can show "Source: Ch 3.2, p. 47".

## 5. Question generation

### 5.1 Flow per chapter

1. **Concept map:** the model lists the chapter's examinable items: definitions, facts, formulas, procedures, cause–effect, comparisons, worked examples. Each item has its source spans. A target count of questions per concept follows from the item's importance and the user's settings.
2. **Type selection** by content (not everything is multiple choice):

| Content | Suitable types |
|---|---|
| Definition | identification, MCQ, fill-in, flashcard |
| Fact / date / name | MCQ, true/false, identification |
| Formula | numerical problem, formula-based MCQ, fill-in of a term |
| Procedure / sequence | ordering, scenario |
| Comparison | matching, MCQ ("which is true of X but not Y") |
| Cause–effect, principle | scenario, analytical reasoning |
| Code | output prediction, code interpretation |

3. **Generation:** structured output per question (schema in [DATA_MODELS.md](DATA_MODELS.md)). It includes `source_spans` (quote + page), `explanation`, `difficulty` (1–5, with a definition per level) and `cognitive_level` (remember / understand / apply / analyze). For math it adds a machine-checkable `solution_program`.

### 5.2 Prompt rules (summary of the system prompt)

- Use only information from the given source text. If a question needs outside knowledge, set `requires_external_knowledge: true` and say what is assumed.
- Exactly one correct answer for single-answer types. Distractors must be plausible: same category as the answer, based on common misconceptions or nearby concepts from the same chapter, similar length and grammar.
- Never use "all of the above" / "none of the above", double negatives, or trick wording.
- Do not copy long passages. Questions test understanding, not sentence matching ("transformative" use, spec section 13).
- The explanation says *why* the answer is right and why the most tempting distractor is wrong, and cites the source.
- Existing questions found in the material (Scenario A) are extracted **word for word** with their original key, never regenerated.

### 5.3 Prompt management

Prompts live in `services/worker/ai/prompts/` as versioned files (`generate_mcq.v3.md`). Every question stores the prompt version that produced it. A prompt change triggers re-validation of a sample, not regeneration of everything.

## 6. Answer validation

Each question goes through these checks. Results are stored per check.

| # | Check | How | Fails if |
|---|---|---|---|
| 1 | Schema | Structured output + Pydantic | anything missing or the wrong type |
| 2 | Source support | Each `source_span.quote` must be found (fuzzy ≥ 0.9) in the cited chunk; the key's main claim must be in a span | quote not found; key unsupported |
| 3 | Deterministic math | SymPy runs `solution_program`; compares with the key (tolerance, units, rounding rule); checks that no distractor evaluates to the key | mismatch, or a distractor equals the key |
| 4 | Blind answer | A separate verifier call gets the question + source **without the key** and answers it | the verifier's answer ≠ key |
| 5 | Ambiguity | The verifier rates whether any distractor is defensibly correct | yes, or "unsure" |
| 6 | Explanation consistency | The verifier checks that the explanation supports the key and does not contradict the source | contradiction |
| 7 | Item-writing heuristics | Rules: longest-option cue, "all of the above", absolute words, negative stems without emphasis, overlap between stem and key | warnings lower the confidence score |
| 8 | Duplicate | Embedding cosine ≥ 0.92 within the reviewer, plus normalised-text similarity | near-duplicate of an existing item |

Resulting `validation_status`:

- `validated`: checks 1–6 pass, no blocking warnings.
- `needs_review`: passes, but with warnings, or `requires_external_knowledge`, or the extraction of the source page was poor.
- `low_confidence`: a soft failure (verifier unsure, fuzzy source match).
- `failed_validation`: any hard failure. The item is kept for the user to see and fix, never served.

Only `validated` + approved items (or validated items with the "use before review" setting) enter study pools (TD-013).

Users can report a question from anywhere ("Report incorrect answer"). A report pulls the item from pools immediately and marks it `needs_review`.

## 7. Costs

### 7.1 Unit prices used (2026-11-29; re-check before budgeting)

| Item | Price |
|---|---|
| Claude Opus 5.5 | $4 / $20 per M tokens (in/out) |
| Claude Sonnet 5.5 | $2 / $10 |
| Claude Haiku 5.5 | $0.10 / $0.50 (prompts ≤100k) |
| Claude Batch API | 50% off the above |
| OpenAI text-embedding-3-small | $0.02 / M tokens |
| Mistral OCR | $4 / 1,000 pages |
| Mathpix Convert API | $0.005 / page |
| Supabase | Free; Pro $25/month + compute |

### 7.2 Estimated cost to process one document

Assumptions: a **300-page textbook**, ~500 tokens/page (150k tokens), ~2 questions per page (600 questions), grouped validation (all questions from one chunk verified in one call), prompt caching on instructions. That comes to about **1.0M input + 0.35M output tokens**.

| Model setup | Standard | With Batch API |
|---|---|---|
| Opus 5.5 for every stage | ~$11 | **~$5.50** |
| Sonnet 5.5 for every stage | ~$5.50 | ~$2.80 |
| Haiku 5.5 for every stage | ~$0.30 | ~$0.15 |
| Opus 5.5 generate + verify, Haiku 5.5 classify | ~$10.40 | ~$5.20 |

Plus, only if needed:
- Scanned book OCR: about **$1.20** (Mistral) or **$1.50** (Mathpix) for 300 pages.
- Embeddings: under **$0.01**.

A **20-page lecture handout** costs about 1/15 of the textbook: roughly $0.35 (Opus, batch) or $0.20 (Sonnet, batch).

**Study assistant:** about 6k input (retrieved passages) + 500 output tokens per message, so about $0.034/message on Opus 5.5, $0.017 on Sonnet 5.5, and $0.001 on Haiku 5.5.

These are planning estimates. The first real measurement happens in Phase 3 on our own test documents, and this table gets updated with measured numbers.

### 7.3 Estimated monthly running cost (early testing)

Scenario: the owner + 20 testers, each importing 1 textbook and 2 handouts and sending 50 assistant messages a month.

| Setup | AI / month | Infra / month | Total |
|---|---|---|---|
| Opus 5.5, batch | ~$170 | $0–50 | ~$170–220 |
| Sonnet 5.5, batch | ~$85 | $0–50 | ~$85–135 |
| Haiku 5.5 classify + Sonnet generate | ~$75 | $0–50 | ~$75–125 |
| Owner only, during development | ~$5–15 | $0 (free tiers) | ~$5–15 |

### 7.4 Cost controls (built in from Phase 3)

- Results cached by `(document_hash, step, step_version)`, so the same file uploaded twice is processed once.
- Batch API for whole-book processing (results usually ready within hours; the user sees "Processing…" per chapter).
- Configurable generation limits per reviewer: questions per chapter (default 20), max pages per import.
- Per-user and global monthly budgets. When reached, jobs wait (status shows why) instead of failing.
- A cost estimate shown **before** processing a large document ("About 600 questions, est. 40 min").
- Admin page with token usage and cost per day, model and stage.

## 8. Study assistant

- Answers questions about the user's own materials: explain, give another example, explain a formula step by step, compare concepts, simplify, make harder questions.
- Retrieval-first: passages from the reviewer are retrieved and cited (chapter, page). If the answer needs outside knowledge, the reply has a visible "Beyond your materials" section.
- Runs through an Edge Function that checks the user's quota and streams the reply. Generated content can be reported in-app (Google Play AI-content policy).

## 9. Limitations (known, stated honestly)

- Handwriting OCR is unreliable without hosted tools; we will say so per page rather than guess.
- Diagrams are extracted as images with captions. Questions *about* diagrams require a vision model and are post-MVP.
- Very long cross-chapter reasoning questions are harder to validate; they start as `needs_review` by default.
- Validation reduces errors but cannot guarantee correctness. That is why user approval and reporting exist.
- Cost figures above are estimates until measured in Phase 3.
