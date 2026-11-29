import { Rng } from "./rng";

export type ObstacleKind = "low" | "high" | "wall" | "cart";
export type PickupKind = "quill" | "magnet" | "shield" | "double";
export type MarkerKind = "gate" | "checkpoint" | "door" | "junction";
export type EntityKind = ObstacleKind | PickupKind | MarkerKind;

export interface Entity {
  id: number;
  kind: EntityKind;
  lane: number; // 0..2 (gates/checkpoints span all lanes, lane = 1)
  z: number; // world position along the track
  /** Pickups float above ground when placed over low barriers. */
  y?: number;
  /** Carts move toward the player (m/s). */
  vz?: number;
  collected?: boolean;
  /** Encounter id for markers. */
  encounterId?: number;
}

/** Vertical extent of obstacles (bottom, top) in metres. */
export const OBSTACLE_BOUNDS: Record<ObstacleKind, [number, number]> = {
  low: [0, 0.8], // jump over
  high: [1.0, 2.6], // slide under
  wall: [0, 3], // change lane
  cart: [0, 2.2], // change lane; moves
};
export const OBSTACLE_HALF_DEPTH: Record<ObstacleKind, number> = { low: 0.3, high: 0.3, wall: 0.8, cart: 1.2 };

interface Row {
  dz: number;
  items: { lane: number; kind: EntityKind; y?: number; vz?: number }[];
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
  { name: "quill-line", tier: 1, length: 30, rows: quills(1, 5, 8) },
  { name: "side-walls", tier: 1, length: 30, rows: [{ dz: 15, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, ...quills(1, 8, 6)] },
  { name: "low-all", tier: 1, length: 30, rows: [{ dz: 18, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, ...quills(1, 15, 3, 2.5, 1.6)] },
  { name: "high-all", tier: 1, length: 30, rows: [{ dz: 18, items: [0, 1, 2].map((lane) => ({ lane, kind: "high" as const })) }] },
  { name: "middle-wall", tier: 1, length: 30, rows: [{ dz: 16, items: [{ lane: 1, kind: "wall" }] }, ...quills(0, 10, 5), ...quills(2, 10, 5)] },
  { name: "wall-low-mix", tier: 2, length: 32, rows: [{ dz: 16, items: [{ lane: 1, kind: "wall" }, { lane: 0, kind: "low" }] }, ...quills(2, 8, 6)] },
  { name: "cart-left", tier: 2, length: 40, rows: [{ dz: 34, items: [{ lane: 0, kind: "cart", vz: -6 }] }, ...quills(1, 10, 8)] },
  { name: "zigzag", tier: 2, length: 40, rows: [{ dz: 12, items: [{ lane: 0, kind: "wall" }, { lane: 1, kind: "wall" }] }, { dz: 26, items: [{ lane: 1, kind: "wall" }, { lane: 2, kind: "wall" }] }, ...quills(2, 6, 3), ...quills(0, 20, 3)] },
  { name: "triple-mix", tier: 2, length: 32, rows: [{ dz: 16, items: [{ lane: 0, kind: "high" }, { lane: 1, kind: "low" }, { lane: 2, kind: "wall" }] }] },
  { name: "funnel", tier: 3, length: 40, rows: [{ dz: 10, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, { dz: 22, items: [{ lane: 1, kind: "low" }] }, { dz: 32, items: [{ lane: 0, kind: "high" }, { lane: 1, kind: "high" }, { lane: 2, kind: "high" }] }] },
  { name: "double-cart", tier: 3, length: 44, rows: [{ dz: 36, items: [{ lane: 0, kind: "cart", vz: -7 }, { lane: 2, kind: "cart", vz: -7 }] }, ...quills(1, 12, 8)] },
  // designed patterns (coin arcs teach the jump, combos are spaced so a jump at top speed never lands in a slide)
  { name: "coin-arc", tier: 1, length: 32, rows: [{ dz: 16, items: [{ lane: 1, kind: "low" }] }, ...[1.0, 1.7, 2.1, 2.1, 1.7, 1.0].map((y, i) => ({ dz: 11 + i * 2, items: [{ lane: 1, kind: "quill" as const, y }] }))] },
  { name: "slalom", tier: 2, length: 50, rows: [{ dz: 8, items: [{ lane: 0, kind: "wall" }] }, { dz: 21, items: [{ lane: 2, kind: "wall" }] }, { dz: 34, items: [{ lane: 0, kind: "wall" }] }, ...quills(2, 6, 2), ...quills(1, 13, 2), ...quills(0, 19, 2), ...quills(1, 26, 2), ...quills(2, 32, 2)] },
  { name: "split-choice", tier: 2, length: 34, rows: [{ dz: 18, items: [{ lane: 0, kind: "high" }, { lane: 1, kind: "wall" }, { lane: 2, kind: "low" }] }, ...[1.0, 1.7, 2.1, 1.7, 1.0].map((y, i) => ({ dz: 14 + i * 2, items: [{ lane: 2, kind: "quill" as const, y }] }))] },
  { name: "jump-then-slide", tier: 2, length: 54, rows: [{ dz: 6, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, { dz: 38, items: [0, 1, 2].map((lane) => ({ lane, kind: "high" as const })) }, ...quills(1, 14, 6)] },
  { name: "narrow-pass", tier: 3, length: 58, rows: [{ dz: 8, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, { dz: 14, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }, { lane: 1, kind: "low" }] }, { dz: 20, items: [{ lane: 0, kind: "wall" }, { lane: 2, kind: "wall" }] }, { dz: 40, items: [{ lane: 0, kind: "wall" }, { lane: 1, kind: "high" }, { lane: 2, kind: "wall" }] }, ...quills(1, 24, 5)] },
  { name: "rhythm", tier: 3, length: 80, rows: [{ dz: 6, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, { dz: 36, items: [0, 1, 2].map((lane) => ({ lane, kind: "high" as const })) }, { dz: 66, items: [0, 1, 2].map((lane) => ({ lane, kind: "low" as const })) }, ...quills(1, 46, 6)] },
  { name: "stairs", tier: 3, length: 36, rows: [{ dz: 10, items: [{ lane: 1, kind: "low" }, { lane: 2, kind: "wall" }] }, { dz: 20, items: [{ lane: 1, kind: "high" }, { lane: 0, kind: "wall" }] }, ...quills(1, 26, 4)] },
];

const LANE_BLOCKERS: ReadonlySet<EntityKind> = new Set(["wall", "cart"]);

/** Static check used by tests: every row leaves a lane free of lane blockers. */
export function rowIsPassable(row: Row): boolean {
  const blocked = new Set(row.items.filter((i) => LANE_BLOCKERS.has(i.kind)).map((i) => i.lane));
  return blocked.size < 3;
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

  constructor(seed: string) {
    this.rng = new Rng(seed + ":track");
  }

  newId(): number {
    return this.nextId++;
  }

  /** Append one obstacle chunk for the given tier. */
  chunk(tier: 1 | 2 | 3): Entity[] {
    const options = TEMPLATES.filter((t) => t.tier <= tier && (this.allowCarts || !t.rows.some((r) => r.items.some((i) => i.kind === "cart"))));
    const tpl = this.rng.pick(options);
    const mirror = this.rng.next() < 0.5;
    const out: Entity[] = [];
    for (const row of tpl.rows) {
      for (const item of row.items) {
        const lane = mirror ? 2 - item.lane : item.lane;
        out.push({ id: this.newId(), kind: item.kind, lane, z: this.cursor + row.dz, y: item.y, vz: item.vz });
      }
    }
    this.sincePowerup += tpl.length;
    if (this.sincePowerup > 350 && this.rng.next() < 0.35) {
      this.sincePowerup = 0;
      const kind = this.rng.pick(["magnet", "shield", "double"] as const);
      out.push({ id: this.newId(), kind, lane: this.rng.int(0, 2), z: this.cursor + 3, y: 0.8 });
    }
    this.cursor += tpl.length;
    return out;
  }

  /** Reserve an empty stretch (for questions) and return its start z. */
  calm(length: number): number {
    const start = this.cursor;
    this.cursor += length;
    return start;
  }
}
