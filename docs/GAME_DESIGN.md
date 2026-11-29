# Game Design

**Status:** Proposed (2026-11-29). Not implemented. Numbers are starting values to tune in Phase 1 playtests.

**Originality rule:** the runner genre (three lanes, jump, slide, coins) is a shared genre convention we use freely. We do **not** copy any specific game's characters, art, music, level layouts, names, UI or signature props from Subway Surfers, Temple Run or others. The world, characters and obstacles below are our own.

## 1. Core loop

Pick a reviewer (or "Mixed") → run → meet question encounters → answer → see feedback and explanations → keep running until a crash → results screen (run score **and** knowledge report, side by side) → spend coins on cosmetics → run again or review mistakes.

## 2. Controls

| Action | Touch | Keyboard | On-screen (optional) |
|---|---|---|---|
| Lane left / right | swipe ← / → | ← / → or A / D | arrow buttons |
| Jump | swipe ↑ | ↑ / W / Space | jump button |
| Slide | swipe ↓ | ↓ / S | slide button |
| Pause | tap pause / app goes to background | Esc / P | pause button |
| Answer (gate) | steer into the lane | lanes | — |
| Answer (card) | tap the choice / type | 1–4, Enter | — |

- Swipe recognised at ≥ 30 px within ≤ 250 ms; direction by the dominant axis.
- **Input buffer** 150 ms: a swipe slightly before the end of a jump is not lost.
- Lane change takes 0.12 s, with an eased curve. Jump: 0.8 s airtime, apex 2.3 m, reached at 42% of the jump (fast ease-out rise, heavier ease-in fall). Slide: 0.75 s, hitbox height halved. Swiping down in the air makes a fast drop.
- **Ruins Run only:** at a corner, swipe toward the turn within 24 m before it. Missing the turn means falling off the path. A sideswipe or a stumble starts the pursuers' chase (8 s); a second one in that time and they catch you.
- The game auto-pauses when the app is backgrounded, on a phone call, or when the window loses focus.

## 3. Movement and difficulty

- Speed starts at 10 m/s and eases up to 22 m/s over about 3 km, then grows slowly.
- Obstacle density rises with distance; every 400–600 m comes a calm stretch (rhythm, and room for questions).
- The track is built from hand-authored **chunks** (20–40 m long, each tagged with a difficulty) picked by a seeded random generator. Chunk rules guarantee there is always a way through.
- Game difficulty (speed, density) and question difficulty are **separate dials**. The learning system picks questions; the game only asks for "a gate question" or "a checkpoint question".

## 4. Obstacles, collectibles, power-ups (original set, placeholder names)

World proposal: **"The Endless Archive"**, a floating city of paper bridges, ink canals and brass machinery where a courier runs to deliver knowledge. *(Proposed; the theme needs approval.)*

| Obstacle | Avoid by |
|---|---|
| Low ink barrier | jump |
| Swinging lamp bar | slide |
| Book-stack wall (one lane) | change lane |
| Rolling cart (moving along a lane) | change lane early |
| Gap in the bridge | jump |
| Wide gate (two lanes blocked) | the one free lane |

Collectibles: **quills** (coins), XP sparks, rare cosmetic tokens.

Power-ups (game-only; none changes academic scoring): **Magnet** (pulls quills), **Shield** (absorbs one crash *or* one wrong-answer penalty), **Glide** (short float over obstacles), **Double quills** (10 s).

## 5. Question encounters

Different kinds, so questions never feel identical and each type gets a fitting interaction. The game requests a kind; the learning system supplies a question that fits it.

| Encounter | How it plays | Question types allowed | Time |
|---|---|---|---|
| **Answer Gates** | A banner shows the question ahead; the world goes into slow motion (×0.35); 2–3 lanes carry the answers; run through your answer | true/false, MCQ with ≤ 3 short choices (≤ 6 words each), short identification as choices | reading time (see below), in slow motion |
| **Checkpoint** | The runner slows to a stop at an archway; a clean question card appears over a dimmed world; the run resumes after the answer | any type, including numeric/equation input, matching, ordering, code | untimed, or a generous allowance |
| **Knowledge Door** | A sealed side path full of quills; answer to open it; skipping just means the normal path | MCQ, identification | short allowance, no penalty for skipping |
| **Gauntlet** | Every ~1.5 km: 3–5 gate questions in a row on one topic; streak bonus | gate-eligible types | as gates |
| **Guardian** (boss) | At milestones a guardian of a topic blocks the bridge: 5 checkpoint questions; 4 of 5 defeats it (chest reward); otherwise it retreats and the run continues | any | as checkpoint |

**Time allowance** (computed per question, never a fixed short timer):

```
allowance = base(type) + words_in_question × 0.28 s + words_in_choices × 0.2 s + complexity_bonus
base: T/F 3 s · MCQ 4 s · identification 6 s · numeric/formula: untimed checkpoint
complexity_bonus: +50% for difficulty ≥ 4, +100% if it contains LaTeX
```

If the allowance for a gate would exceed 9 s of slow motion, the question becomes a **checkpoint** instead. Readability always wins over keeping the run fast (spec 3.2).

**Calm question presentation (cognitive load):** when a question appears, effects and particles fade, music ducks, the background dims, and the card uses large, high-contrast text. No flashy animation on the question itself.

### Rewards and penalties

| Outcome | Effect |
|---|---|
| Correct | +quills, +XP, short "focus boost" (quill multiplier), streak counter up |
| Wrong | Explanation shown (checkpoint: on the card; gate: a short line, then the full explanation on the results screen). Lose the shield if you have one, otherwise the quill multiplier resets and the runner stumbles (brief slowdown). **The run does not end.** |
| Timeout on a gate | Counts as "no answer" (FSRS: Again), no extra penalty |
| Skip (doors only) | Nothing |

Crashing into obstacles is the only way a run ends (TD-015). Revive once per run with quills (cosmetic currency; no real money).

## 6. Scoring and results

- **Run score** = distance × multiplier + quills. Personal best, ghost of the best run (post-MVP).
- **Knowledge report** for the run: questions answered, accuracy, per-topic results, items added to the error notebook, mastery changes, next review times.
- The results screen shows both scores separately, with knowledge first.

## 7. Progression and economy

- **Player level** from XP. XP is mostly from correct answers and completed study sessions, plus a little from distance, so levelling reflects studying more than running.
- **Quills** buy cosmetics: characters, skins, trails, environments.
- **Achievements** for both tracks: game ("Run 5 km"), learning ("Master a chapter", "7-day study streak").
- Daily reward: a small quill gift for completing the daily goal (studying, not just running).
- **No paid currency in the MVP.** Later monetisation may sell cosmetics only. Nothing bought with money can affect academic results, hints, question access or mastery (spec 3.5).

## 7a. Shop (as built, TD-026)

| Section | What | Effect |
|---|---|---|
| Characters | 7 looks (Courier, Courier · Midnight, Scholar, Sunrise, Brasswright, Night Owl, Head Archivist) with accessories | looks only |
| Boards | Paper Glider (free), Ink Skimmer (high jump), Steady Brass (never stumbles), Lodestone (quill magnet) | double-tap or B to ride for 30 s; absorbs one crash; one ride per charge |
| Upgrades | Magnet, Double quills: 5 levels, 10 s → 25 s (150 → 2,400 quills) | longer power-ups |
| Items | Board rides ×3, Head start (start with a shield), Score booster (start at ×2 quills) | used up when played |
| Trails, Worlds | ink, sparks, mint ribbon; dawn and neon grid worlds | looks only |

Rule: quills only, no real money, no random boxes. Nothing in the shop changes questions, hints, answer checking or mastery.

## 8. Environments and characters (proposals; need approval)

- MVP: one environment ("Endless Archive") and one original character with run, jump, slide, land, stumble, win and lose animations.
- Later: Clockwork Laboratory, Neon Data Grid, Jungle Ruins of Lost Languages, Orbital Library. Any subject can use any environment; we never require a unique world per subject.
- Style direction: stylized low-poly, soft gradients, warm rim lighting, chunky readable silhouettes (also good for mobile performance).

## 8a. Game modes (as built, TD-029)

| Mode | Setting | Mechanics | Music |
|---|---|---|---|
| Sky Town Dash | floating storybook town | 3 lanes, carts, market stalls, bridges | Urban Rush |
| Ruins Run | jungle ruins on a cliff spine | 3 lanes plus corners to turn at, rope bridges, logs to jump, beams to slide under, standing stones; raiders chase after a stumble | Relic Pursuit |

Both modes share the question encounters, coins, power-ups, boards and progression.

## 8b. World areas (as built, TD-030)

Every 480 m the world changes area, through a gateway:

| Mode | Areas in order (then repeat) |
|---|---|
| Sky Town Dash | Market Quarter → Skyship Docks → Castle Ramparts |
| Ruins Run | Jungle Causeway → Temple Halls → Cliffside Falls |

Ruins Run corners: every 120–200 m. The run-up opens on the turn side, a torch-lit arch frames the side passage, a carved wall closes the way ahead, and the camera leans toward the turn from 45 m out.

Obstacle patterns now include coin arcs (teach the jump), slalom, split choice, jump-then-slide, narrow pass and rhythm. Combos are spaced so a jump at top speed (24 m airborne) never lands inside a slide obstacle.

## 8c. Trains and town pacing (as built, TD-031)

- **Trains** block one lane for 20–40 m and are too tall to jump: change lanes. Patterns: one train beside you, two trains leaving a single safe lane (with jump/slide obstacles in it), switching between trains, trains plus walls, and oncoming trains (they start moving 40 m before you reach them).
- **Fairness rules:** one lane is always free; trains keep open track before and after them so chunks never squeeze the only gap; jump and slide obstacles in the same lane are at least 18 m apart.
- **Difficulty:** tier 2 patterns from 300 m and tier 3 from 1 km; spacing tightens to 85% by 2 km while speed rises.
- **Start:** a 3.75 s intro (banner, 3, 2, 1, GO!), with no movement before GO.

## 9. Game modes roadmap

| Mode | MVP? | Notes |
|---|---|---|
| Endless Runner | **Yes** | gates, checkpoints, knowledge doors; gauntlet and guardian if time allows |
| Practice Mode (cards, no running) | **Yes** | needed for long/math items and calm study |
| Error Notebook retry | **Yes** | a practice session from mistakes |
| Timed Exam Simulation | Post-MVP | mock exams (FEATURES F-30) |
| Survival, Boss Challenge, Daily Challenge, Revision | Post-MVP | reuse the encounter system |
| Multiplayer / friend challenges | Later | same seed + same question set for fairness |

## 10. Accessibility

Reduced-motion mode (no slow-mo zoom, softer camera); colour-blind-safe gate colours **plus** letters A/B/C; adjustable text size; pause anywhere; "Calm mode" (all questions as checkpoints, slower speed); left-handed button layout; screen-reader labels on all menus. The 3D run itself can't be screen-reader accessible, so practice mode is the full-feature alternative.
