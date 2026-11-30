import type { Entity } from "./track";
import type { Rng } from "./rng";
import { LANE_WIDTH } from "./constants";

/**
 * Stages: reusable gameplay segments with an entry, a body and an exit, strung together by the
 * track generator so every run travels through a different sequence of places.
 *
 * - street: the ground-level railway (the default between stages)
 * - trainTop: run up a ramp car onto a line of parked trains and along their roofs (3.2 m up): roof
 *   vents to jump, signal gantries to slide under, equipment housings that block a lane, gaps between
 *   cars to jump; the line ends with a drop back to the track
 * - tunnel: an underground run through a portal, tunnels and a station, then out again
 */
export type StageKind = "street" | "trainTop" | "tunnel";
export interface Stage {
  kind: StageKind;
  z0: number;
  z1: number;
}

/**
 * Districts of Neon City: each is a real place with its own buildings, obstacles, trains, light and
 * sound, and its own gameplay personality (how often trains appear). A run visits them in a shuffled
 * order (always starting in the Rail District), each for DISTRICT_LEN metres.
 */
export type District = "rail" | "chinatown" | "yards" | "downtown";
export const DISTRICT_LEN = 520; // 13 world stretches of 40 m
/** share of track chunks that are train patterns, per district */
export const TRAIN_BIAS: Record<District, number> = { rail: 0.45, chinatown: 0.12, yards: 0.65, downtown: 0.5 };
export function districtOrder(rng: Rng): District[] {
  const rest: District[] = ["chinatown", "yards", "downtown", "rail"];
  const out: District[] = ["rail"];
  for (let cycle = 0; cycle < 6; cycle++) {
    const bag = [...rest];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [bag[i], bag[j]] = [bag[j]!, bag[i]!];
    }
    if (bag[0] === out[out.length - 1]) bag.push(bag.shift()!); // never the same district twice in a row
    out.push(...bag);
  }
  return out;
}

/** Height of a train roof (a train's collision box is 0..3.2 m). */
export const ROOF = 3.2;
export const CAR_LEN = 20;
export const CAR_GAP = 3.5;
export const RAMP_LEN = 12;

const laneOfX = (x: number) => Math.max(0, Math.min(2, Math.round(1 - x / LANE_WIDTH)));

/**
 * The surface height under a point: train roofs (every train is a surface you can stand on once you're
 * up there) and ramp cars that rise from the track to roof height.
 */
export function floorAt(entities: Entity[], z: number, x: number): number {
  const lane = laneOfX(x);
  let h = 0;
  for (const e of entities) {
    if (e.lane !== lane) continue;
    if (e.kind === "train") {
      const half = (e.len ?? CAR_LEN) / 2;
      if (z >= e.z - half && z <= e.z + half) h = Math.max(h, ROOF);
    } else if (e.kind === "ramp") {
      const len = e.len ?? RAMP_LEN;
      const t = (z - (e.z - len / 2)) / len;
      // the ramp tops out a little before its end: a short level run-off onto the first roof
      if (t >= 0 && t <= 1) h = Math.max(h, ROOF * Math.min(1, t / 0.82));
      else if (t > 1 && t <= 1 + 0.5 / len) h = Math.max(h, ROOF);
    }
  }
  return h;
}

/**
 * Builds a train-top section starting at `z0`. Returns its entities and where it ends. The layout
 * always keeps a way through: the main line runs the whole way (jump its gaps, or step across to a
 * neighbouring roof where one runs alongside); housings that block the main line only appear where
 * a neighbouring roof gives a way round.
 */
export function buildTrainTop(rng: Rng, z0: number, newId: () => number): { entities: Entity[]; end: number } {
  const out: Entity[] = [];
  // the main line runs on an outer lane and the neighbouring roof in the middle, so the far lane is
  // always free track: a runner who stays on the ground is never boxed in between train lines
  const main = rng.next() < 0.5 ? 0 : 2;
  const side = 1;
  out.push({ id: newId(), kind: "ramp", lane: main, z: z0 + RAMP_LEN / 2, len: RAMP_LEN });
  const cars = rng.int(4, 6);
  // each car after the first either has a gap before it (jump it) or carries one piece of roof
  // equipment, never both, so a jump's landing never meets another obstacle
  type Feature = "gap" | "vent" | "gantry" | "housing" | "none";
  const plan: Feature[] = ["none"];
  for (let i = 1; i < cars; i++) {
    const prev = plan[i - 1]!;
    const r = rng.next();
    plan.push(prev === "gap" ? (r < 0.4 ? "vent" : r < 0.7 ? "gantry" : r < 0.9 ? "housing" : "none") : r < 0.55 ? "gap" : r < 0.75 ? "vent" : r < 0.9 ? "gantry" : "housing");
  }
  let z = z0 + RAMP_LEN;
  const carStarts: number[] = [];
  for (let i = 0; i < cars; i++) {
    if (plan[i] === "gap") z += CAR_GAP;
    carStarts.push(z);
    out.push({ id: newId(), kind: "train", lane: main, z: z + CAR_LEN / 2, len: CAR_LEN });
    z += CAR_LEN;
  }
  const end = z;
  // a neighbouring line of cars over the middle of the section: somewhere to step across to
  const sideFrom = 1 + rng.int(0, 1);
  const sideTo = Math.min(cars - 1, sideFrom + rng.int(1, 2));
  const sideStart = carStarts[sideFrom]! - 4;
  const sideEnd = carStarts[sideTo]! + CAR_LEN;
  out.push({ id: newId(), kind: "train", lane: side, z: (sideStart + sideEnd) / 2, len: sideEnd - sideStart });
  const sideCovers = (a: number, b: number) => a >= sideStart + 2 && b <= sideEnd - 2;
  for (let i = 1; i < cars; i++) {
    const s = carStarts[i]!;
    const mid = s + CAR_LEN / 2;
    const f = plan[i]!;
    if (f === "vent") out.push({ id: newId(), kind: "low", lane: main, z: mid, base: ROOF }); // a roof vent unit: jump it
    else if (f === "gantry") for (let l = 0; l < 3; l++) out.push({ id: newId(), kind: "high", lane: l, z: mid, base: ROOF }); // a signal gantry: slide
    else if (f === "housing" && sideCovers(mid - 3, mid + 3)) out.push({ id: newId(), kind: "wall", lane: main, z: mid, len: 1.6, base: ROOF }); // step across and back
    // coins along the roof, clear of the equipment
    for (let k = 2; k < CAR_LEN - 1; k += 3) if (Math.abs(s + k - mid) > 2.5) out.push({ id: newId(), kind: "quill", lane: main, z: s + k, y: ROOF + 0.8 });
    // coins arcing over a gap reward the jump
    if (f === "gap") for (let k = -1; k <= 1; k++) out.push({ id: newId(), kind: "quill", lane: main, z: s - CAR_GAP / 2 + k * 1.4, y: ROOF + 1.6 - Math.abs(k) * 0.5 });
  }
  return { entities: out, end };
}
