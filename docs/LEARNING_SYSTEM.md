# Learning System

**Status:** Proposed (2026-11-29). Not implemented. This is the third pillar ("Learning Intelligence"), and lives in `packages/learning`. It is subject-agnostic and game-mode-agnostic: it sees questions, topics and answers, never documents or 3D scenes.

## 1. What it measures

Every answer from every mode (runner, practice, flashcards, mock exam, error notebook) becomes one **answer event**:

```
question_id, topic_id, mode, encounter_kind, correct, response_ms, time_allowance_ms,
hints_used, choices_count, answered_at, run_id (if from a run)
```

From answer events we derive, per subject → chapter → topic → question type → question:

- accuracy (recent: last 10 attempts; historical: all)
- attempts, incorrect attempts, repeated mistakes on the same item
- average response time relative to the allowance
- predicted recall today (FSRS retrievability) and stability (how long memory lasts)
- coverage: share of a topic's active questions the user has seen
- self-rated confidence, only when the user explicitly gives it (optional in flashcards)

**Game metrics are stored separately** (distance, collisions, coins, run duration, reaction time) and never feed mastery (spec 3.3).

## 2. Spaced repetition: FSRS

- One FSRS card per (user, question), using `ts-fsrs` (FSRS-6) with default parameters. Per-user parameter optimisation after ~400 reviews (the threshold Anki uses).
- Target retention: 0.90 by default, adjustable (0.80–0.95) in settings. Near an exam date the plan may raise it.
- **Rating from an answer** (FSRS needs Again / Hard / Good / Easy):

| Situation | Rating |
|---|---|
| Wrong, or "I don't know" | Again |
| Correct with a hint, or slower than 1.5× the allowance | Hard |
| Correct | Good |
| Correct, fast (< 0.5× allowance), not a guessable format | Easy |
| Correct on a gate with 2–3 choices (guessable) | at most **Good** |
| True/false answered correctly | at most **Good**, and counts as half evidence for mastery |

- Wrong or forgotten items come back sooner; well-known items come back later, because that is what FSRS does. Review logs are append-only, so the card state can always be recomputed (also for sync conflicts).

## 3. Topic mastery

- `mastery(topic) = Σ wᵢ · Rᵢ / Σ wᵢ` over the topic's questions the user has seen. Rᵢ is FSRS retrievability today **if the latest answer to that question was correct, otherwise 0** (FSRS rates recall near 100% right after any review, including a wrong one), and wᵢ grows with difficulty (1 + 0.25·(difficulty − 1)).
- Shown with **coverage** ("72% mastery · 40% of topic seen"), because high mastery over few items is not the same as knowing the topic.
- **Evidence threshold:** "Not enough data" until ≥ 5 attempts across ≥ 3 distinct questions. One answer never sets mastery.
- Mastery decays on its own as retrievability drops with time. That models forgetting, so "90% last month" can become "70% today" without new answers.
- Levels for UI: Not started · Learning (< 50%) · Practising (50–79%) · Strong (80–89%) · Mastered (≥ 90% and coverage ≥ 80%).
- Post-MVP: Elo-style item difficulty calibration across users of the same question set (Pelánek 2016) to correct generator difficulty estimates.

## 4. Session builder (adaptive question selection)

Before a run or practice session, the session builder makes a **session pack**: an ordered list of question IDs plus everything needed to show them offline.

Default mix for a pack of N questions:

| Slice | Share | Rule |
|---|---|---|
| Due reviews | ~60% | FSRS due today, lowest retrievability first |
| Weak topics | ~25% | topics with the lowest mastery (with enough data), weighted by (1 − mastery) |
| New material | ~15% | unseen approved questions, in outline order, so lessons build up |

Constraints:

- **Coverage:** every in-scope topic gets at least one item per 7 days, so mastered subjects are not abandoned. With Algebra at 90%, Geometry at 85% and Probability at 40%, Probability gets most weak-topic slots, but Algebra and Geometry still appear through due reviews and the coverage rule.
- **No topic over 40%** of a pack unless the user chose "focus on one topic".
- **Interleave:** consecutive questions come from different topics where possible (interleaving research).
- **Fit to the encounter:** the game asks for, e.g., a gate question (short, ≤ 3 choices). The builder keeps a sub-queue per encounter kind and never forces a long math problem into a gate.
- **Fresh mistakes:** an item answered wrong earlier in the same session comes back once, 5–10 questions later.
- **Empty pool:** if nothing is due and nothing new is left, the pack fills with the lowest-retrievability items, and the UI says "You're ahead of schedule".

The same builder serves all modes. Only the parameters change (mock exam = fixed distribution by subject and difficulty, no adaptation during the exam).

## 5. Study plans

Inputs: exam date (optional), daily minutes, target subjects, study days per week.

- Estimated minutes per item: MCQ 0.5, true/false 0.25, identification 0.75, numeric/formula 2.0, scenario 1.5 (measured per user after a week and then replaced by their own averages).
- Plan = new items per day (spreading the uncovered questions over the days left) + predicted reviews (from FSRS intervals).
- **Realism check:** if the needed minutes are more than the daily minutes, the plan says so plainly and offers choices: extend the time, focus on weak/high-weight topics, or accept partial coverage. It never shows an impossible daily load as if it were fine.
- The plan is recalculated nightly, and after missed days it redistributes gently. It caps catch-up at 1.5× the normal daily load.

## 6. Error notebook

A view over answer events where `correct = false`: original question, the user's answer, correct answer, explanation, source reference, all incorrect attempts with dates. Items leave the notebook after 2 consecutive correct answers on different days (they stay in history). The user can retry any item, or build a practice session from the notebook.

## 7. Analytics shown to the user

Overall mastery; mastery by subject/chapter/topic; strongest and weakest topics; recent accuracy (7/30 days); study streak (with freeze days); **study time vs game time** (study time = time a question or explanation is on screen + time in study modes; game time = running time); questions answered; questions mastered; upcoming reviews (today, next 7 days).

## 8. Reminders (post-MVP, opt-in)

At most one study reminder a day, at the user's chosen time, only when reviews are due. Exam countdown at 30/14/7/3/1 days. No guilt messages, no streak-loss threats. Quiet hours respected.
