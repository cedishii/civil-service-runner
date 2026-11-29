# Phase 0 Planning Report

**Date:** 2026-11-29 · **For:** the project owner · **Status:** waiting for approval. **No implementation has started.**

Each section is a short summary; the linked docs hold the details and sources.

## 1. Refined product vision

A mobile-first study game that turns *any* learning material into a validated, source-cited question bank, then lets you practise it in a real 3D runner (and in calm practice modes) while FSRS-based scheduling makes sure you remember it. Civil Service is the first demo subject, not the scope. → [PROJECT_OVERVIEW](PROJECT_OVERVIEW.md)

## 2. Competitor analysis

No product combines **a real game + any import + grounded, validated questions + spaced repetition + math**. The closest is **Study Surfers** (iOS), a runner made from pasted notes that is limited to true/false and terms, with no sources, validation, scheduling or math. NotebookLM leads on source grounding but has no game or retention model; Anki/RemNote lead on scheduling (FSRS) but have no import intelligence or motivation layer; Kahoot/Gimkit-style games reward speed and luck. → [RESEARCH §1](RESEARCH.md#1-competitors-and-adjacent-products)

## 3. Research findings that shape the design

- Practice testing and spacing are the two "high utility" techniques (Dunlosky 2013); multiple-choice practice works as well as recall (Adesope 2017). The whole game is a retrieval-practice vehicle.
- Explanations beat right/wrong feedback, so every answer gets one.
- Irrelevant flashy detail hurts learning, especially under time limits, so the world calms down when a question appears.
- Time pressure hurts multi-step problems, so math pauses the run.
- Games help learning and retention modestly (d ≈ 0.29–0.36) and work best with multiple sessions plus other instruction, so we keep practice modes next to the runner.
- LLM questions contain convincing errors, so a validation pipeline and user approval are mandatory.
→ [RESEARCH §2](RESEARCH.md#2-learning-science)

## 4. Recommended game mechanics

Three lanes, jump, slide, quills, power-ups, rising speed, built from seeded hand-authored chunks. Five encounter kinds: **answer gates** (slow motion, short items only), **checkpoints** (paused cards for anything long or mathematical), **knowledge doors** (optional bonus), **gauntlets**, **guardians** (bosses). Time allowances are computed per question. **Wrong answers cost a shield or multiplier but never end the run**; crashes do. Results show the knowledge report first. → [GAME_DESIGN](GAME_DESIGN.md)

## 5. Recommended technology stack

| Layer | Recommendation | Main alternative |
|---|---|---|
| Client | TypeScript + React + Vite, packaged with **Capacitor** (Android/iOS) + PWA | Flutter + embedded Unity |
| Game | **Three.js** in a framework-free package, behind a **real-device performance gate** | **Unity 6** if the gate fails |
| Backend | **Supabase** (Postgres, Auth, Storage, RLS, pgvector, Queues) | Firebase / custom API |
| Document worker | **Python** (PyMuPDF, Docling, MinerU, python-docx, SymPy) | — |
| AI | provider-neutral interface; **Claude** default | Gemini, OpenAI |
| Scheduling | **FSRS** (`ts-fsrs`) | SM-2 |
| Math | **KaTeX** render, **MathLive** input, **SymPy** validation | MathJax |

Why web-first: half the product is a serious study tool (editing, math, analytics, chat), one language end to end, testable headless, instant web demo. The risk is Android WebView performance, hence the gate (p95 ≤ 18 ms on a mid-range phone). → [TECHNICAL_DECISIONS](TECHNICAL_DECISIONS.md), [ARCHITECTURE](ARCHITECTURE.md)

## 6. AI document processing architecture

Validate → extract per page (text layer, then local OCR, then hosted OCR only if enabled) → structure → outline → context-aware chunks that never split definitions, tables or formulas → classify (lesson / existing Q&A / answer key) → per-chapter jobs with status and retry → processing report that lists unreadable pages. Cached per step so nothing is regenerated needlessly. → [ARCHITECTURE §4](ARCHITECTURE.md#4-reviewer-engine-worker--questions-package), [AI_SYSTEM §2–4](AI_SYSTEM.md)

## 7. Question generation and validation

Concept map per chapter → content-driven question types → structured output with source quotes, explanation, difficulty, and a SymPy `solution_program` for math. Eight validation checks: schema, source support, deterministic math, a blind verifier, ambiguity, explanation consistency, item-writing heuristics, duplicates. The result is a status of validated / needs review / low confidence / failed. Only validated + approved items reach learners. Existing questions in documents are kept word for word. → [AI_SYSTEM §5–6](AI_SYSTEM.md#5-question-generation)

## 8. Math and science strategy

LaTeX as the stored form, KaTeX rendering, MathLive equation input with a mobile keyboard, SymPy re-computing every numeric key. Local MinerU for formula-heavy pages; Mathpix ($0.005/page) when quality matters. Math items are never timed tightly. Basic numeric math arrives in Phases 2–3; math OCR in Phase 6.

## 9. Learning intelligence architecture

FSRS per question, with ratings derived from correctness, time and hints (guessable formats capped at "Good"). Topic mastery = difficulty-weighted predicted recall today, shown with coverage and an evidence threshold. The session builder takes ~60% due, ~25% weak topics and ~15% new, with coverage and interleaving rules. Realistic study plans warn when a goal doesn't fit. Study time and game time are tracked separately. → [LEARNING_SYSTEM](LEARNING_SYSTEM.md)

## 10. Visual asset workflow

Placeholders and CC0 packs first. Later: Tripo (characters, auto-rig) or Meshy (props) → Blender cleanup → Mixamo animations, with every asset's licence and human edits logged. **Higgsfield makes images and video, not 3D**, so it is for concept art and marketing only. Purely AI-generated art isn't copyrightable (US Copyright Office, 2025), so human editing matters. Nothing is purchased without approval. → [TD-017](TECHNICAL_DECISIONS.md#td-017-art-pipeline), [RESEARCH §4.7](RESEARCH.md)

## 11. Database and data models

Reviewers → documents → pages → chunks (pgvector + full-text) → outline nodes → concepts → questions (sources, validation results, reports, revisions). Learning: FSRS cards, append-only answer events, topic mastery, study plans. Game: runs, wallet, inventory, achievements. Ops: AI usage and budgets. RLS on everything. → [DATA_MODELS](DATA_MODELS.md)

## 12. Security and privacy

RLS + private storage with signed URLs; upload checks (magic bytes, size/page caps, encrypted files rejected, no macros, malware scan, sandboxed parsing); no keys on the device; full deletion including embeddings; consent per purpose under the Philippine Data Privacy Act; in-app reporting for AI content (Google Play rule); no redistribution of uploaded material. → [ARCHITECTURE §8](ARCHITECTURE.md#8-security-and-privacy-summary), [PRODUCT_REQUIREMENTS NFR-20–26](PRODUCT_REQUIREMENTS.md#3-non-functional-requirements)

## 13. Cost estimates

- **One 300-page textbook:** about **$5.50** (Opus 5.5, batch), **$2.80** (Sonnet 5.5, batch) or **$0.15** (Haiku 5.5, batch). Add about $1.20–1.50 if it needs OCR.
- **One 20-page handout:** about $0.20–0.35.
- **Development, owner only:** about **$5–15/month** on free infrastructure tiers.
- **Early testing with 20 testers:** about **$75–220/month** depending on models.

Built-in controls: caching, batch processing, generation limits, budgets, estimates before processing. These are estimates and get replaced with measured numbers in Phase 3. → [AI_SYSTEM §7](AI_SYSTEM.md#7-costs)

## 14. Technical risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Android WebView 3D performance too low | Medium | High | Phase 1 device gate; Unity fallback behind stable contracts |
| Generated questions wrong or ambiguous | High | High | 8-check validation, approval, reporting, SymPy |
| Poor extraction from messy/scanned PDFs | High | Medium | per-page quality scores, honest reports, hosted OCR option |
| AI costs grow with users | Medium | High | batch, caching, limits, budgets, cheaper model tiers |
| Scope creep (the spec is huge) | High | High | strict MVP list; phases with exit criteria |
| Copyright complaints about uploaded books | Low–Med | Medium | private by default, no redistribution, transformative items |
| Game fun vs learning tension | Medium | High | encounter variety, calm question UX, playtests each phase |
| Solo developer bandwidth | High | Medium | reuse libraries (ts-fsrs, KaTeX, Docling), placeholder art |

## 15. MVP scope

Reviewers; PDF + DOCX import with chapter jobs and reports; MCQ, T/F, identification, fill-blank and numeric items; validation + approval + reporting; runner with gates, checkpoints and knowledge doors; practice mode; error notebook; FSRS + mastery + progress; KaTeX; accounts and sync. Everything else is post-MVP. → [PRODUCT_REQUIREMENTS §4](PRODUCT_REQUIREMENTS.md#4-mvp-scope-proposed)

## 16. Development roadmap

0 ✔ research → 1 monorepo + runner prototype + **performance gate** → 2 question engine + practice + demo set + basic FSRS → 3 Supabase + import + AI pipeline → 4 game integration → 5 learning system (**MVP complete**) → 6 math OCR & advanced documents → 7 features & polish. → [ROADMAP](ROADMAP.md)

## 17. Documentation structure

`CLAUDE.md` (rules) · `README.md` (intro/setup) · `docs/README.md` (index) · overview, requirements, architecture, technical decisions, features, AI system, learning system, game design, data models, UI/UX, roadmap, testing, research, ideas & decisions, development log, this report · `CHANGELOG.md`. → [docs/README](README.md)

---

## Decisions that need your approval

1. **Stack:** web-first TypeScript + Capacitor + Three.js with the device performance gate and a Unity fallback (TD-003, TD-004). *Recommended: approve.*
2. **Backend:** Supabase, free tier during development (TD-005). *Recommended: approve.*
3. **AI provider and models:** Claude as the default; which model per stage (Opus 5.5 for best quality, Sonnet 5.5 or Haiku 5.5 to save money); a monthly budget cap (e.g. $20/month during development) (TD-007).
4. **Paid OCR:** allow Mistral OCR / Mathpix later, or local-only (TD-009). *Recommended: local-only until Phase 6.*
5. **MVP scope** as listed in §15.
6. **Wrong answers don't end runs** (TD-015). *Recommended: approve.*
7. **Art theme:** "The Endless Archive" and a courier character, or another direction.
8. **Licence:** keep MIT or switch to all-rights-reserved (TD-019). *Recommended: all-rights-reserved while commercial.*
9. **Accounts to create when we reach them:** Supabase (Phase 3), an AI API key with a spend limit (Phase 3), Google Play Console ($25 one-time, at publishing).
10. **Phone for the performance gate:** which Android device(s) you can test on.
