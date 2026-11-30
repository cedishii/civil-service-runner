export const TICK = 1 / 60;
export const LANE_COUNT = 3;
export const LANE_WIDTH = 2.2;
/** Lane 0 is the left lane on screen. The camera looks down +z, so screen-left is world +x. */
export const laneX = (lane: number) => (1 - lane) * LANE_WIDTH;

export const LANE_CHANGE_SEC = 0.12;
export const JUMP_SEC = 0.8;
export const JUMP_HEIGHT = 2.3;
/** Share of the jump spent rising: a fast, powerful rise and a slightly heavier fall. */
export const JUMP_RISE = 0.42;

/** Jump height for progress p (0..1): ease-out rise, ease-in fall. */
export function jumpCurve(p: number, height = JUMP_HEIGHT): number {
  if (p <= 0 || p >= 1) return 0;
  if (p < JUMP_RISE) {
    const k = 1 - p / JUMP_RISE;
    return height * (1 - k * k);
  }
  const q = (p - JUMP_RISE) / (1 - JUMP_RISE);
  return height * (1 - q * q);
}
export const SLIDE_SEC = 0.75;
export const INPUT_BUFFER_SEC = 0.15;

export const PLAYER_HALF_WIDTH = 0.4;
export const PLAYER_HALF_DEPTH = 0.4;
export const PLAYER_HEIGHT = 1.8;
export const PLAYER_SLIDE_HEIGHT = 0.9;

export const START_SPEED = 13; // a brisk start (was 10)
export const MAX_SPEED = 30;

/** Speed in m/s for a distance in metres: eases from 10 to ~22 over ~3 km, then grows slowly. */
export function speedAt(distance: number): number {
  const eased = START_SPEED + 12 * (1 - Math.exp(-distance / 1200));
  return Math.min(MAX_SPEED, eased + Math.max(0, distance - 3000) * 0.0008);
}

/** Difficulty tier 1..3 used to pick track chunks. */
export function tierAt(distance: number): 1 | 2 | 3 {
  if (distance < 300) return 1;
  if (distance < 1000) return 2;
  return 3;
}

/** Town runs tighten up as they go: chunks shrink to 85% of their authored length by ~2 km. */
export function paceAt(distance: number): number {
  return Math.max(0.85, 1 - Math.max(0, distance - 300) / 1700 * 0.15);
}

/** the question appears this far before its gate (the stretch before it is kept clear) */
export const GATE_PROMPT_DISTANCE = 95;
export const MIN_TIME_SCALE = 0.15;
export const MAX_GATE_TIME_SCALE = 0.6;
export const STUMBLE_SEC = 1.5;
export const STUMBLE_SPEED_FACTOR = 0.6;
export const INVULNERABLE_SEC = 1.2;
export const POWERUP_SEC = 10;
export const BOARD_SEC = 30;
export const REVIVE_COST = 100;
export const MAGNET_RANGE = 5;

// Temple mode: corners every 120-200 m (6-10 s at cruising speed), aligned to the 40 m world stretches the view uses.
export const JUNCTION_ALIGN = 40;
/** How far before a corner a swipe in its direction counts as the turn. */
export const TURN_WINDOW = 24;
/** Seconds the pursuers stay close after a stumble; a second stumble in that time gets you caught. */
export const CHASER_SEC = 8;

/** Hearts per run: a crash costs one (and knocks you aside) instead of ending the run. */
export const MAX_HEARTS = 3;
/** a right answer gives a short dash: faster, and it smashes through small obstacles */
export const BOOST_SEC = 1.4;
export const BOOST_SPEED = 0.35;

/** How many questions a run asks (picked before the run). */
export type QuizPace = "easy" | "normal" | "hard";
export const QUIZ_PACE: Record<QuizPace, { spacing: [number, number]; prompt: number; quick: boolean; timeFactor: number; maxSlow: number; stops: boolean }> = {
  // a question now and then, plenty of reading time
  easy: { spacing: [520, 760], prompt: 95, quick: false, timeFactor: 1.15, maxSlow: 0.6, stops: true },
  // the classic mix: gates, checkpoints, doors and gauntlets
  normal: { spacing: [220, 320], prompt: 95, quick: false, timeFactor: 1, maxSlow: 0.6, stops: true },
  // quick-fire: short questions every ~10 s, answered on the run (no stops), obstacles in between
  hard: { spacing: [95, 140], prompt: 120, quick: true, timeFactor: 0.8, maxSlow: 0.85, stops: false },
};
