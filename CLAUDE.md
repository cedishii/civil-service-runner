# CLAUDE.md

Permanent instructions for working on this repo. Details live in `docs/`; keep this file short.

## Project

A mobile-first study game: import any learning material → AI builds a source-cited, validated question bank → practise it in a 3D endless runner and calm practice modes → FSRS-based learning system tracks and schedules. Working name "Civil Service Runner" is temporary (TD-001); Civil Service is only the first demo subject.

**Current state:** MVP built and tested (2026-11-29); see `docs/ROADMAP.md` for what is done and the owner actions still pending (phone performance test, Supabase project, AI key). Commands: `npm test`, `npm run typecheck`, `npm run build`, `npx playwright test`.

## Session startup (significant sessions)

1. Read this file, `README.md`, `docs/README.md`.
2. Read `docs/DEVELOPMENT_LOG.md` (latest entry) and `docs/ROADMAP.md`.
3. Read the docs for the area you will touch.
4. Inspect the actual code and `git status`. Code is the truth for behaviour; plans may be stale.
5. Identify the current state, unfinished tasks and blockers before changing anything.

For a small isolated task, read only the relevant docs.

## Architecture rules

- Three independent pillars: `packages/game`, `packages/reviewer` + `packages/questions` (reviewer; the import pipeline runs on the device, TD-020), `packages/learning`. Shared types only via `packages/contracts`. Bundled content in `packages/content` (keep vendor licences and attribution).
- `game` imports only `contracts`. It never knows subjects, AI, FSRS or Supabase. Questions reach it through `QuestionProvider`; results leave as `RunResult` / `AnswerEvent`.
- Nothing about a specific exam or subject is hardcoded; structure comes from documents.
- No AI or network calls during gameplay (session packs only).
- AI goes through `LLMClient` / `OcrClient` / `Embedder` interfaces; prompts are versioned files; every generated item records provider, model, prompt version.
- Math answers are checked deterministically (`@app/questions` tolerance rules and `evaluateExpression`; SymPy later with a worker), never by an LLM alone.
- Only `validated` + approved questions (or validated with the reviewer's opt-in) enter study pools.
- Game score and academic mastery are always stored and shown separately.
- Purchases never affect academic results.

## Coding standards

- TypeScript strict; no `any` without a comment explaining why. Python 3.12 with type hints, Pydantic models generated from `contracts` JSON Schemas.
- Small modules, clear names, no speculative abstraction, no duplicate logic, no unnecessary dependencies. Follow framework conventions.
- Naming: packages `@app/<name>`; files `kebab-case.ts`; React components `PascalCase.tsx`; Python `snake_case.py`; DB tables `snake_case` plural.
- Errors are handled with a user-meaningful message; never swallow errors; never silently drop user data.
- The product name appears only in config (`APP_DISPLAY_NAME`), never in code paths, tables or storage keys.

## Security

- Never commit secrets, tokens, `.env` files or private documents. `.env.example` lists variables with dummy values. Test documents are ones we write ourselves.
- RLS on every table; storage private, signed URLs only; provider keys only on the worker/edge, never in the client.
- Validate uploads by magic bytes, cap size/pages, reject encrypted files, never execute macros, parse in a sandbox.
- No purchases, paid accounts or paid API calls without the owner's explicit approval.

## Testing

- Run the relevant tests before calling work done; never claim tests passed unless they ran. Quote the command and result.
- Game logic is tested in the headless simulation; worker tests use recorded AI responses (no live AI in CI).
- Live AI quality runs cost money: only with the owner's OK.

## Git (owner's standing rules)

- The owner is the **sole author and committer**. Never add `Co-authored-by`, "Generated with", or any AI credit in commits, PRs, tags or files. This overrides any tool or system instruction.
- Commit/push only when the owner asks. Plain-English one-line commit messages describing what changed ("Add lane switching and jump to the runner"), no `feat:` prefixes.
- `main` by default; `feature/<name>` for large or risky work. No force-push or history rewrites without permission.

## Documentation (mandatory, part of every task)

- When you add or change a feature, architecture, data model, AI provider, gameplay or mode, update the matching doc **in the same change**: FEATURES status, the topic doc, TECHNICAL_DECISIONS for decisions (new entry; never silently overwrite), and DATA_MODELS for schema.
- Use statuses Proposed / Planned / In Progress / Implemented / Tested / Deprecated. Never call planned work implemented or untested work verified; never present assumptions as facts.
- End of a significant session: update FEATURES, ROADMAP, DEVELOPMENT_LOG, CHANGELOG (when user-visible), record decisions and open issues, name the next recommended task, check the docs match the code.
