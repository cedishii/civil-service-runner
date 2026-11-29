# Development Log

Significant sessions only, newest first.

## 2026-11-29: Phase 0: bootstrap, research, architecture, documentation

**Completed**
- Repository created with the standard bootstrap: private GitHub repo `cedishii/civil-service-runner`, `main`, README, `.gitignore`, MIT licence.
- Online research: competitors (NotebookLM, StudyFetch, Quizlet, Anki, Knowt, RemNote, Duolingo, Kahoot!, Wayground, Brilliant, Gimkit/Blooket, Study Surfers and other quiz runners); learning science (retrieval practice, spacing, interleaving, feedback, seductive details, time pressure, FSRS, knowledge tracing, gamification, serious games, LLM question quality); engines (Unity, Godot, Unreal, Three.js/R3F, Babylon); packaging (Capacitor, React Native, Flutter+Unity); backend (Supabase); parsing/OCR (Docling, MinerU, Marker, Mistral OCR, Mathpix, LlamaParse); LLM and embedding prices; math (KaTeX, MathJax, MathLive, SymPy); asset tools (Higgsfield, Meshy, Tripo, Rodin, Mixamo); copyright, Google Play AI-content policy, the Philippine Data Privacy Act; Civil Service pass rates and coverage.
- Wrote the documentation foundation: CLAUDE.md, README, CHANGELOG and all docs in `docs/`.

**Important decisions** (all *Proposed*, waiting for approval): web-first TypeScript client with Capacitor (TD-003); Three.js game behind a real-device performance gate with Unity as the fallback (TD-004); Supabase (TD-005); Python worker (TD-006); provider-neutral AI with Claude as the default (TD-007); FSRS (TD-010); KaTeX/MathLive/SymPy (TD-012); wrong answers never end a run (TD-015).

**Issues / open points**
- Many competitor prices come from third-party pages and conflict; marked as "reported".
- Civil Service coverage not confirmed from csc.gov.ph itself.
- The licence (MIT) may not suit a commercial product (TD-019).

**Remaining work / next steps**
- Owner reviews [PLANNING_REPORT.md](PLANNING_REPORT.md) and approves or changes the decisions listed there.
- Then Phase 1, step 1 (see ROADMAP).
