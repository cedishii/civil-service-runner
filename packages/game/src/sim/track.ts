import { Rng } from "./rng";

export type ObstacleKind = "low" | "high" | "wall" | "cart" | "train";
export type PickupKind = "quill" | "magnet" | "shield" | "double" | "heart";
export type MarkerKind = "gate" | "checkpoint" | "door" | "junction" | "minor" | "ramp";
export type EntityKind = ObstacleKind | PickupKind | MarkerKind;

export interface Entity {
  id: number;
  kind: EntityKind;
  lane: number; // 0..2 (gates/checkpoints span all lanes, lane = 1)
  z: number; // world position along the track
  /** Pickups float above ground when placed over low barriers. */
  y?: number;
  /** Carts and trains move toward the player (m/s). */
  vz?: number;
  /** Trains: length along the track in metres (z is the centre). */
  len?: number;
  /** Obstacles on a raised surface (train roofs): their collision box starts at this height. */
  base?: number;
  collected?: boolean;
  /** Encounter id for markers. */
  encounterId?: number;
}

/** Vertical extent of obstacles (bottom, top) in metres. */
export const OBSTACLE_BOUNDS: Record<ObstacleKind, [number, number]> = {
  low: [0, 1.25], // jump over (a solid lane-wide barricade; the jump peaks at 2.3 m)
  high: [1.0, 3.8], // slide under (a tall, heavy structure over a clear opening)
  wall: [0, 4.4], // change lane
  cart: [0, 2.2], // change lane; moves
  train: [0, 3.2], // a long lane-blocker: too tall to jump, change lane
};
export const OBSTACLE_HALF_DEPTH: Record<ObstacleKind, number> = { low: 0.3, high: 0.3, wall: 0.8, cart: 1.2, train: 10 };
/** Half the length an obstacle occupies along the track. */
export const halfDepth = (e: { kind: string; len?: number }): number => (e.len !== undefined && (e.kind === "train" || e.kind === "wall") ? e.len / 2 : OBSTACLE_HALF_DEPTH[e.kind as ObstacleKind] ?? 0.3);

interface Row {
  dz: number;
  items: { lane: number; kind: EntityKind; y?: number; vz?: number; len?: number }[];
}
export interface ChunkTemplate {
  name: string;
  tier: 1 | 2 | 3;
  length: number;
  rows: Row[];
}

const quills = (lane: number, from: number, count: number, gap = 2.5, y?: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({ dz: from + i * gap, items: [{ lane, kind: "quill" as const, y }] }));

/** Hand-authored chunks. Rule: no row blocks all three lanes with lane-blocking obstacles. */
export const TEMPLATES: ChunkTemplate[] = [
  { name: "coin-corridor", tier: 1, length: 34, rows: [{ dz: 17, items: [{ lane: 0, kind: "wall", len: 14 }, { lane: 2, kind: "wall", len: 14 }] }, ...quills(1, 8, 8)] },
  { name: "side-walls", tier: 1, length: 30, rows: [{ dz: 15, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, ...quills(1, 8, 6)] },
  { name: "low-all", tier: 1, length: 30, rows: [{ dz: 18, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, ...quills(1, 15, 3, 2.5, 1.6)] },
  { name: "high-all", tier: 1, length: 30, rows: [{ dz: 18, items: [0, 1, 2].map((lane) => ({ lane, kind: "high" as const })) }] },
  { name: "middle-wall", tier: 1, length: 30, rows: [{ dz: 16, items: [{ lane: 1, kind: "wall" }] }, ...quills(0, 10, 5), ...quills(2, 10, 5)] },
  { name: "wall-low-mix", tier: 2, length: 32, rows: [{ dz: 16, items: [{ lane: 1, kind: "wall" }, { lane: 0, kind: "low" }] }, ...quills(2, 8, 6)] },
  { name: "cart-left", tier: 2, length: 40, rows: [{ dz: 34, items: [{ lane: 0, kind: "cart", vz: -6 }] }, { dz: 12, items: [{ lane: 2, kind: "low" }, { lane: 1, kind: "low" }] }, ...quills(1, 18, 6)] },
  { name: "zigzag", tier: 2, length: 40, rows: [{ dz: 12, items: [{ lane: 0, kind: "wall" }, { lane: 1, kind: "wall" }] }, { dz: 26, items: [{ lane: 1, kind: "wall" }, { lane: 2, kind: "wall" }] }, ...quills(2, 6, 3), ...quills(0, 20, 3)] },
  { name: "triple-mix", tier: 2, length: 32, rows: [{ dz: 16, items: [{ lane: 0, kind: "high" }, { lane: 1, kind: "low" }, { lane: 2, kind: "wall" }] }] },
  { name: "funnel", tier: 3, length: 48, rows: [{ dz: 10, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, { dz: 22, items: [{ lane: 1, kind: "low" }] }, { dz: 40, items: [{ lane: 0, kind: "high" }, { lane: 1, kind: "high" }, { lane: 2, kind: "high" }] }] },
  { name: "double-cart", tier: 3, length: 44, rows: [{ dz: 36, items: [{ lane: 0, kind: "cart", vz: -7 }, { lane: 2, kind: "cart", vz: -7 }] }, { dz: 12, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }, { lane: 1, kind: "low" }] }, ...quills(1, 18, 6)] },
  // designed patterns (coin arcs teach the jump, combos are spaced so a jump at top speed never lands in a slide)
  { name: "coin-arc", tier: 1, length: 32, rows: [{ dz: 16, items: [{ lane: 1, kind: "low" }] }, ...[1.0, 1.7, 2.1, 2.1, 1.7, 1.0].map((y, i) => ({ dz: 11 + i * 2, items: [{ lane: 1, kind: "quill" as const, y }] }))] },
  { name: "slalom", tier: 2, length: 50, rows: [{ dz: 8, items: [{ lane: 0, kind: "wall" }] }, { dz: 21, items: [{ lane: 2, kind: "wall" }] }, { dz: 34, items: [{ lane: 0, kind: "wall" }] }, ...quills(2, 6, 2), ...quills(1, 13, 2), ...quills(0, 19, 2), ...quills(1, 26, 2), ...quills(2, 32, 2)] },
  { name: "split-choice", tier: 2, length: 34, rows: [{ dz: 18, items: [{ lane: 0, kind: "high" }, { lane: 1, kind: "wall" }, { lane: 2, kind: "low" }] }, ...[1.0, 1.7, 2.1, 1.7, 1.0].map((y, i) => ({ dz: 14 + i * 2, items: [{ lane: 2, kind: "quill" as const, y }] }))] },
  { name: "jump-then-slide", tier: 2, length: 54, rows: [{ dz: 6, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, { dz: 38, items: [0, 1, 2].map((lane) => ({ lane, kind: "high" as const })) }, ...quills(1, 14, 6)] },
  { name: "narrow-pass", tier: 3, length: 58, rows: [{ dz: 8, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, { dz: 14, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }, { lane: 1, kind: "low" }] }, { dz: 20, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, { dz: 40, items: [{ lane: 0, kind: "wall" }, { lane: 1, kind: "high" }, { lane: 2, kind: "wall" }] }, ...quills(1, 24, 5)] },
  { name: "rhythm", tier: 3, length: 80, rows: [{ dz: 6, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, { dz: 36, items: [0, 1, 2].map((lane) => ({ lane, kind: "high" as const })) }, { dz: 66, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, ...quills(1, 46, 6)] },
  // ---- barricade sequences: long lane-wide barriers working together ----
  { name: "barricade-corridor", tier: 1, length: 40, rows: [{ dz: 16, items: [{ lane: 0, kind: "wall", len: 10 }, { lane: 2, kind: "wall", len: 10 }] }, { dz: 16, items: [{ lane: 1, kind: "low" }] }, ...quills(1, 8, 4), ...[1.0, 1.7, 2.1, 1.7].map((y, i) => ({ dz: 14 + i * 2, items: [{ lane: 1, kind: "quill" as const, y }] }))] },
  { name: "barricade-chicane", tier: 2, length: 46, rows: [{ dz: 10, items: [{ lane: 1, kind: "wall", len: 8 }, { lane: 0, kind: "low" }] }, { dz: 24, items: [{ lane: 0, kind: "wall", len: 8 }, { lane: 2, kind: "high" }] }, { dz: 38, items: [{ lane: 2, kind: "wall", len: 8 }, { lane: 1, kind: "low" }] }] },
  { name: "barricade-gauntlet", tier: 2, length: 56, rows: [{ dz: 8, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, { dz: 30, items: [{ lane: 0, kind: "wall", len: 6 }, { lane: 2, kind: "wall", len: 6 }, { lane: 1, kind: "high" }] }, { dz: 48, items: [{ lane: 1, kind: "wall", len: 6 }] }, ...quills(0, 40, 3), ...quills(2, 40, 3)] },
  { name: "barricade-wall-run", tier: 3, length: 56, rows: [{ dz: 22, items: [{ lane: 1, kind: "wall", len: 28 }] }, { dz: 12, items: [{ lane: 0, kind: "low" }] }, { dz: 30, items: [{ lane: 0, kind: "high" }] }, { dz: 16, items: [{ lane: 2, kind: "high" }] }, { dz: 34, items: [{ lane: 2, kind: "low" }] }, ...quills(0, 16, 4)] },
  { name: "barricade-stagger", tier: 3, length: 64, rows: [{ dz: 8, items: [{ lane: 0, kind: "wall", len: 6 }, { lane: 1, kind: "wall", len: 6 }] }, { dz: 29, items: [{ lane: 1, kind: "wall", len: 6 }, { lane: 2, kind: "wall", len: 6 }] }, { dz: 50, items: [{ lane: 0, kind: "wall", len: 6 }, { lane: 1, kind: "wall", len: 6 }] }, { dz: 58, items: [{ lane: 2, kind: "low" }] }, ...quills(2, 6, 3), ...quills(0, 27, 3)] },
  // ---- long lane-blocking trains (town): decisions, not just dodges ----
  { name: "train-side", tier: 1, length: 48, rows: [{ dz: 22, items: [{ lane: 0, kind: "train", len: 30 }] }, ...quills(1, 10, 10)] },
  { name: "train-tease", tier: 1, length: 44, rows: [{ dz: 20, items: [{ lane: 2, kind: "train", len: 26 }] }, { dz: 26, items: [{ lane: 1, kind: "low" }] }, ...[1.0, 1.7, 2.1, 1.7, 1.0].map((y, i) => ({ dz: 22 + i * 2, items: [{ lane: 1, kind: "quill" as const, y }] }))] },
  { name: "train-pair", tier: 2, length: 56, rows: [{ dz: 26, items: [{ lane: 0, kind: "train", len: 38 }, { lane: 2, kind: "train", len: 38 }] }, { dz: 14, items: [{ lane: 1, kind: "low" }] }, { dz: 40, items: [{ lane: 1, kind: "high" }] }, ...quills(1, 20, 6)] },
  { name: "train-switch", tier: 2, length: 86, rows: [{ dz: 20, items: [{ lane: 1, kind: "train", len: 28 }] }, { dz: 60, items: [{ lane: 0, kind: "train", len: 32 }] }, ...quills(2, 10, 14, 3)] },
  { name: "train-wall", tier: 2, length: 52, rows: [{ dz: 24, items: [{ lane: 0, kind: "train", len: 36 }] }, { dz: 14, items: [{ lane: 1, kind: "wall" }] }, { dz: 34, items: [{ lane: 1, kind: "wall" }] }, { dz: 24, items: [{ lane: 2, kind: "low" }] }, ...quills(1, 20, 4)] },
  { name: "train-maze", tier: 3, length: 84, rows: [{ dz: 21, items: [{ lane: 0, kind: "train", len: 30 }] }, { dz: 32, items: [{ lane: 2, kind: "train", len: 30 }] }, { dz: 27, items: [{ lane: 1, kind: "high" }] }, { dz: 62, items: [{ lane: 1, kind: "train", len: 22 }] }, { dz: 66, items: [{ lane: 0, kind: "low" }] }, ...quills(1, 10, 6)] },
  { name: "double-train", tier: 3, length: 62, rows: [{ dz: 30, items: [{ lane: 1, kind: "train", len: 44 }, { lane: 2, kind: "train", len: 44 }] }, { dz: 14, items: [{ lane: 0, kind: "low" }] }, { dz: 44, items: [{ lane: 0, kind: "high" }] }, ...quills(0, 20, 6)] },
  { name: "moving-train", tier: 3, length: 88, rows: [{ dz: 66, items: [{ lane: 1, kind: "train", len: 24, vz: -8 }] }, { dz: 14, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, { dz: 36, items: [{ lane: 0, kind: "high" }, { lane: 2, kind: "high" }] }, ...quills(1, 20, 4), ...quills(0, 44, 6)] },
  { name: "stairs", tier: 3, length: 42, rows: [{ dz: 8, items: [{ lane: 1, kind: "low" }, { lane: 2, kind: "wall" }] }, { dz: 28, items: [{ lane: 1, kind: "high" }, { lane: 0, kind: "wall" }] }, ...quills(1, 32, 4)] },
];

const LANE_BLOCKERS: ReadonlySet<EntityKind> = new Set(["wall", "cart", "train"]);

/**
 * Static check used by tests: at every point along a template, at least one lane is free of lane
 * blockers (trains count over their whole length).
 */
export function templateIsPassable(tpl: ChunkTemplate): boolean {
  const spans: { lane: number; from: number; to: number }[] = [];
  for (const row of tpl.rows)
    for (const i of row.items)
      if (LANE_BLOCKERS.has(i.kind)) {
        const h = i.len !== undefined ? i.len / 2 : i.kind === "train" ? 10 : i.kind === "cart" ? 1.2 : 0.8;
        spans.push({ lane: i.lane, from: row.dz - h, to: row.dz + h });
      }
  const blockedAt = (z: number) => new Set(spans.filter((sp) => z >= sp.from - 0.4 && z <= sp.to + 0.4).map((sp) => sp.lane));
  // reachability: whichever lane the runner enters in, there must be a way through, moving only into
  // lanes that are open at that point (a free lane you can't get to doesn't count)
  for (const start of [0, 1, 2]) {
    let here = new Set([start]);
    for (let z = -10; z <= tpl.length + 10; z += 0.5) {
      const blocked = blockedAt(z);
      const next = new Set([...here].filter((l) => !blocked.has(l)));
      // spread sideways through open neighbours (lane changes take a few metres, allowed between samples)
      let grew = true;
      while (grew) {
        grew = false;
        for (const l of [...next]) for (const n of [l - 1, l + 1]) if (n >= 0 && n <= 2 && !blocked.has(n) && !next.has(n)) { next.add(n); grew = true; }
      }
      // a lane that is blocked now but was reachable just before may have been left in time
      if (!next.size) return false;
      here = next;
    }
  }
  return true;
}

/** Static check used by tests: every row leaves a lane free of lane blockers. */
export function rowIsPassable(row: Row): boolean {
  const blocked = new Set(row.items.filter((i) => LANE_BLOCKERS.has(i.kind)).map((i) => i.lane));
  return blocked.size < 3;
}

/** Metres between chunks' lane-blockers: enough to cross two lanes at top speed. */
const SEAM_GAP = 14;
/** Metres between one chunk's last jump/slide obstacle and the next chunk's first (a jump covers ~16 m). */
const ACTION_GAP = 16;
const trims = new Map<ChunkTemplate, { lead: number; length: number }>();
/**
 * Authored templates have generous empty run-ins and run-outs; back to back they left long stretches
 * with nothing to do. A chunk now starts 6 m before its first obstacle and ends 8 m after its last
 * (moving obstacles keep their full run-in). Spacing inside a pattern is unchanged, so fairness holds.
 */
export function trimOf(tpl: ChunkTemplate): { lead: number; length: number } {
  let t = trims.get(tpl);
  if (!t) {
    const obstacleRows = tpl.rows.filter((r) => r.items.some((i) => LANE_BLOCKERS.has(i.kind) || i.kind === "low" || i.kind === "high"));
    const moving = tpl.rows.some((r) => r.items.some((i) => i.vz));
    const starts = obstacleRows.map((r) => r.dz - Math.max(0, ...r.items.map((i) => (i.len ?? 0) / 2)));
    const ends = obstacleRows.map((r) => r.dz + Math.max(0.5, ...r.items.map((i) => (i.len ?? 0) / 2)));
    const first = starts.length ? Math.min(...starts) : 0;
    const last = ends.length ? Math.max(...ends) : tpl.length;
    const lead = moving ? 0 : Math.max(0, first - 5);
    t = { lead, length: Math.max(10, Math.min(tpl.length, last + 6) - lead) };
    trims.set(tpl, t);
  }
  return t;
}

export interface ReservedStretch {
  kind: "calm";
  length: number;
}

/** Generates the track lazily ahead of the player. */
export class TrackGenerator {
  private rng: Rng;
  private nextId = 1;
  /** World z where the next chunk starts. */
  cursor = 30; // a little empty run-up at the start
  private sincePowerup = 0;
  /** Temple mode has no rolling carts. */
  allowCarts = true;
  /** Long trains: the town only. */
  allowTrains = true;
  /** how often train patterns are picked (set per district) */
  trainBias = 0.45;
  /** Compresses chunks as the run goes on (1 = as authored). Set by the simulation. */
  pace = 1;
  /** End of the last lane-blocker placed (for safe seams between chunks). */
  lastBlockerEnd = -Infinity; // (read and set by stages too)
  lastActionZ = -Infinity;

  constructor(seed: string) {
    this.rng = new Rng(seed + ":track");
  }

  newId(): number {
    return this.nextId++;
  }

  /** Append one obstacle chunk for the given tier. */
  chunk(tier: 1 | 2 | 3): Entity[] {
    const has = (t: ChunkTemplate, k: EntityKind) => t.rows.some((r) => r.items.some((i) => i.kind === k));
    const options = TEMPLATES.filter((t) => t.tier <= tier && (this.allowCarts || !has(t, "cart")) && (this.allowTrains || !has(t, "train")));
    // trains are the town's signature: favour them once they're unlocked
    const trains = options.filter((t) => has(t, "train"));
    const pool = this.allowTrains && trains.length && this.rng.next() < this.trainBias ? trains : options;
    const tpl = this.rng.pick(pool);
    const k = this.pace;
    const { lead, length } = trimOf(tpl);
    // where chunks meet, leave enough room to cross two lanes between one chunk's last lane-blocker
    // and the next chunk's first, so the seams never create combinations nobody designed
    let firstBlocker = Infinity;
    for (const row of tpl.rows) for (const item of row.items) if (LANE_BLOCKERS.has(item.kind)) firstBlocker = Math.min(firstBlocker, (row.dz - lead - (item.len ?? 1.6) / 2) * k);
    if (firstBlocker < Infinity) this.cursor = Math.max(this.cursor, this.lastBlockerEnd + SEAM_GAP - firstBlocker);
    // and never ask for a second jump/slide while the runner may still be in the air from the last chunk
    let firstAction = Infinity;
    for (const row of tpl.rows) for (const item of row.items) if (item.kind === "low" || item.kind === "high") firstAction = Math.min(firstAction, (row.dz - lead) * k);
    if (firstAction < Infinity) this.cursor = Math.max(this.cursor, this.lastActionZ + ACTION_GAP - firstAction);
    const mirror = this.rng.next() < 0.5;
    const out: Entity[] = [];
    for (const row of tpl.rows) {
      for (const item of row.items) {
        const lane = mirror ? 2 - item.lane : item.lane;
        out.push({ id: this.newId(), kind: item.kind, lane, z: this.cursor + (row.dz - lead) * k, y: item.y, vz: item.vz, len: item.len === undefined ? undefined : item.len * k });
      }
    }
    this.sincePowerup += length * k;
    if (this.sincePowerup > 350 && this.rng.next() < 0.35) {
      this.sincePowerup = 0;
      // hearts are the rarest: they win back a lost life
      const kind = this.rng.pick(["magnet", "magnet", "shield", "shield", "double", "double", "heart"] as const);
      out.push({ id: this.newId(), kind, lane: this.rng.int(0, 2), z: this.cursor + 3, y: 0.8 });
    }
    // small debris in open spots: tripping over it costs speed and brings the pursuer closer
    if (this.rng.next() < 0.45) {
      const z = this.cursor + 3 + this.rng.next() * Math.max(1, length * k - 6);
      const lane = this.rng.int(0, 2);
      // well clear of anything in its lane and of every jump/slide, so it never stacks onto another action
      const clear = out.every((e) => Math.abs(e.z - z) > halfDepth(e) + (e.lane === lane ? 9 : e.kind === "low" || e.kind === "high" ? 7 : 0)) && z - this.lastActionZ > 9;
      if (clear) out.push({ id: this.newId(), kind: "minor", lane, z });
    }
    for (const e of out) if (LANE_BLOCKERS.has(e.kind)) this.lastBlockerEnd = Math.max(this.lastBlockerEnd, e.z + (e.len ?? 1.6) / 2);
    // debris needs a jump too, so it counts as an action: the next chunk never asks for another jump too soon
    for (const e of out) if (e.kind === "low" || e.kind === "high" || e.kind === "minor") this.lastActionZ = Math.max(this.lastActionZ, e.z);
    this.cursor += length * k;
    return out;
  }

  /** Reserve an empty stretch (for questions) and return its start z. */
  calm(length: number): number {
    const start = this.cursor;
    this.cursor += length;
    return start;
  }
}
