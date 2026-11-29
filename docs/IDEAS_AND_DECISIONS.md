# Ideas and Decisions

Product-level ideas and their state. Technical decisions are in [TECHNICAL_DECISIONS.md](TECHNICAL_DECISIONS.md). A suggestion is **never** treated as an approved requirement until it is moved to *Approved* with a date.

## Original ideas (from the owner's master prompt v1.1, 2026-11-29)

These are the owner's requirements; the "Final non-negotiable principles" (spec section 20) are approved by definition:

- Universal subject support; flexible imports; source-grounded AI; proper math; reusable question banks across modes; game independent of subjects; adaptive learning; real gameplay; modular AI providers; privacy; continuous documentation; session continuity; verification; controlled development; maintainability.

Everything else in the spec (specific modes, encounters, economy items, extra features in section 11) is a **proposal** to be scheduled.

## Approved

| Date | Idea | Source |
|---|---|---|
| 2026-11-29 | The 15 non-negotiable principles | owner spec §20 |
| 2026-11-29 | Temporary name `civil-service-runner`; final name after branding research | owner spec §1.2 |
| 2026-11-29 | Research and architecture before implementation; wait for approval | owner spec §19 |

## Proposed (by Claude during Phase 0, waiting for the owner)

| Idea | Why |
|---|---|
| Wrong answers never end a run (TD-015) | keeps game skill and knowledge separate; avoids fear of answering |
| "Calm mode": every question as a checkpoint, slower run | accessibility; long and math-heavy material |
| Knowledge report shown **before** the run score on the results screen | signals that learning is the point |
| "Source peek": tap any question to see the highlighted source page | trust; competitors lack it |
| Cost estimate before processing a big document | no surprise bills; sets time expectations |
| Streak "freeze days" instead of hard streak loss | Duolingo data: slack raised engagement; avoids pressure |
| World theme "The Endless Archive" (paper bridges, ink canals, brass machines) and a courier character | original identity, fits "knowledge" |
| Phase 2 hand-written demo question set | unblocks game/learning work without AI; becomes a test fixture |
| Licence switch to all-rights-reserved (TD-019) | protects a commercial product |

## Deferred

| Idea | Until |
|---|---|
| Multiplayer / friend challenges | after MVP; needs shared sets + fairness rules |
| AI companion with personalities | after the study assistant exists |
| Knowledge world map | Phase 7+ |
| EPUB, URL, YouTube, audio, handwriting imports | after Phase 6 |
| Leagues / leaderboards | optional and off by default if ever added |
| Paid cosmetics | after MVP; never academic advantages |

## Rejected

| Date | Idea | Reason |
|---|---|---|
| 2026-11-29 | Unreal Engine for the runner | oversized binaries and complexity for a stylized mobile runner |
| 2026-11-29 | A general physics engine for runner movement | a kinematic controller is deterministic and testable (TD-014) |
| 2026-11-29 | Paid hints or purchasable answer help | violates "no academic advantage from purchases" |
| 2026-11-29 | Higgsfield as a 3D asset source | it produces images/video, not 3D models; kept for concept art and marketing only |
| 2026-11-29 | Presenting practice questions as official CSC items | misleading; all Civil Service items are labelled original practice questions |

## Product direction changes

None yet.
