# Documentation Index

The permanent knowledge base for the project. Start with the planning report if you are new.

| Document | Purpose |
|---|---|
| [PLANNING_REPORT.md](PLANNING_REPORT.md) | Phase 0 summary and the list of decisions waiting for approval |
| [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md) | Purpose, vision, audience, the three pillars, principles |
| [PRODUCT_REQUIREMENTS.md](PRODUCT_REQUIREMENTS.md) | Workflows, functional and non-functional requirements, MVP scope |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System structure, package boundaries, pipeline, backend, security, deployment |
| [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md) | Every important decision with context, alternatives and status |
| [FEATURES.md](FEATURES.md) | Feature inventory with status, phase and requirement links |
| [AI_SYSTEM.md](AI_SYSTEM.md) | Providers, extraction, OCR, chunking, RAG, generation, validation, costs, limits |
| [LEARNING_SYSTEM.md](LEARNING_SYSTEM.md) | Knowledge tracking, FSRS, mastery, session builder, plans, analytics |
| [GAME_DESIGN.md](GAME_DESIGN.md) | Controls, movement, obstacles, encounters, scoring, economy, modes |
| [DATA_MODELS.md](DATA_MODELS.md) | Tables, relationships, question schema, deletion rules |
| [UI_UX.md](UI_UX.md) | Design principles, visual identity, navigation, screens, flows, accessibility |
| [ROADMAP.md](ROADMAP.md) | Phases, milestones, current phase, blockers, next task |
| [TESTING.md](TESTING.md) | Testing strategy, golden documents, known bugs |
| [RESEARCH.md](RESEARCH.md) | Competitor, learning-science, technology and legal research with sources |
| [IDEAS_AND_DECISIONS.md](IDEAS_AND_DECISIONS.md) | Product ideas: original, proposed, approved, deferred, rejected |
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | Chronological record of significant sessions |

Also at the root: [CLAUDE.md](../CLAUDE.md) (permanent rules), [README.md](../README.md) (introduction and setup), [CHANGELOG.md](../CHANGELOG.md).

## Status vocabulary

Proposed · Planned · In Progress · Implemented · Tested · Deprecated. A doc must never call something Implemented or Tested unless the code exists and the tests were run.

## Source of truth

1. `CLAUDE.md`: rules. 2. `README.md`: intro and setup. 3. `docs/`: specifications. 4. **Source code: what actually happens.** 5. `ROADMAP.md`: planned and current work. 6. `DEVELOPMENT_LOG.md`: history. If a doc disagrees with the code, investigate and fix whichever is wrong.
