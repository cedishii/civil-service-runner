# Civil Service Runner (working name)

A mobile-first study game: import almost any learning material (PDF, DOCX, notes), let AI turn it into a source-grounded, validated question bank, then practise it inside a real 3D endless runner that adapts to what you still need to learn.

The Philippine Civil Service Examination is the first demonstration subject. The platform is meant for any subject.

## Status

**Phase 0 (research and architecture) is complete. No application code exists yet.** The proposed architecture and MVP scope are waiting for approval. See [docs/PLANNING_REPORT.md](docs/PLANNING_REPORT.md).

## Documentation

All project knowledge lives in [docs/](docs/README.md). Start with the [documentation index](docs/README.md).

## Proposed stack (not final)

TypeScript, React, Vite, Three.js and Capacitor on the client; Supabase (Postgres, Auth, Storage, pgvector) as the backend; a Python worker for document processing; provider-neutral AI. Details and alternatives are in [docs/TECHNICAL_DECISIONS.md](docs/TECHNICAL_DECISIONS.md).

## Setup

Not applicable yet. Setup instructions arrive with Phase 1.

License: All rights reserved (see LICENSE).
