import { describe, expect, it } from "vitest";
import type { QuestionProvider } from "@app/contracts";
import { RunSimulation } from "../src/sim/simulation";
import { ROOF, buildTrainTop, floorAt } from "../src/sim/stages";
import { Rng } from "../src/sim/rng";
import { laneX } from "../src/sim/constants";
import type { Entity } from "../src/sim/track";

const noQuestions: QuestionProvider = { next: () => null };
const fresh = (seed = "st") => {
  const sim = new RunSimulation({ hearts: 1, seed, provider: noQuestions, encounterSpacing: null });
  sim.entities = [];
  return sim;
};
const place = (sim: RunSimulation, lane: number) => {
  (sim as unknown as { lane: number }).lane = lane;
  sim.x = laneX(lane);
};
const ticks = (sim: RunSimulation, n: number, each?: () => void) => {
  for (let i = 0; i < n && sim.state === "running"; i++) {
    each?.();
    sim.tick();
  }
};
// keep the generator from adding to the hand-built section
const freeze = (sim: RunSimulation) => {
  (sim as unknown as { fillTrack: () => void }).fillTrack = () => {};
};

/** a careful roof runner: stays on the main line, jumps gaps and vents, slides gantries, steps round housings */
function roofPilot(sim: RunSimulation, main: number) {
  const v = sim.speed;
  const ahead = (k: number) => floorAt(sim.entities, sim.z + k, sim.x);
  const near = sim.entities
    .filter((e) => !e.collected && (e.base ?? 0) >= ROOF - 0.1 && (e.lane === sim.lane || e.kind === "high") && e.z - sim.z > 0 && e.z - sim.z < v * 1.2 + 4)
    .sort((a, b) => a.z - b.z)[0];
  if (sim.base >= ROOF - 0.1 && !sim.jumping && !sim.falling) {
    for (let k = 1; k < 0.35 * v + 1; k += 0.5)
      if (ahead(k) < sim.base - 0.05) {
        if (floorAt(sim.entities, sim.z + k + 5, sim.x) >= ROOF - 0.1 && k > 0.35 * v - 1.5) sim.input("jump");
        break;
      }
  }
  if (near) {
    const d = near.z - sim.z;
    if (near.kind === "low" && !sim.jumping && d < 0.35 * v + 0.6) sim.input("jump");
    if (near.kind === "high" && !sim.sliding && d < 0.3 * v + 0.5) sim.input("slide");
    if (near.kind === "wall" && sim.lane === main && d < 0.5 * v + 3) sim.input(main === 0 ? "right" : "left");
  } else if (sim.lane !== main && sim.base >= ROOF - 0.1 && !sim.jumping && !sim.entities.some((e) => e.kind === "wall" && e.lane === main && e.z - sim.z > -3 && e.z - sim.z < v * 1.2 + 6)) {
    // back onto the main line once past the housing
    sim.input(main === 0 ? "left" : "right");
  }
}

describe("train-top sections", () => {
  it("run up the ramp, across every car and roof feature, and back down: 20 layouts", () => {
    let roofMetres = 0;
    for (let s = 0; s < 20; s++) {
      const sim = fresh(`tt-${s}`);
      freeze(sim);
      const z0 = sim.z + 20;
      const { entities, end } = buildTrainTop(new Rng(`tt-${s}`), z0, (() => { let id = 1000; return () => id++; })());
      sim.entities = entities;
      const main = entities.find((e) => e.kind === "ramp")!.lane;
      place(sim, main);
      let topBase = 0;
      ticks(sim, 60 * 40, () => {
        roofPilot(sim, main);
        topBase = Math.max(topBase, sim.base);
        if (sim.base >= ROOF - 0.1) roofMetres += sim.speed / 60;
        if (sim.z > end + 30) sim.pause();
      });
      expect(topBase, `tt-${s} reached the roof`).toBeGreaterThanOrEqual(ROOF - 0.01);
      expect(sim.state, `tt-${s} at ${Math.round(sim.z - z0)} m into the section`).not.toBe("crashed");
      expect(sim.z).toBeGreaterThan(end + 25);
      expect(sim.base, "back on the track at the end").toBe(0);
    }
    expect(roofMetres).toBeGreaterThan(20 * 60);
  });

  it("falling into a gap between cars crashes into the next car", () => {
    const sim = fresh();
    freeze(sim);
    const z = sim.z;
    sim.entities = [
      { id: 1, kind: "train", lane: 1, z: z + 5, len: 20 },
      { id: 2, kind: "train", lane: 1, z: z + 5 + 20 + 4, len: 20 },
    ] as Entity[];
    place(sim, 1);
    sim.base = sim.y = ROOF;
    const events: string[] = [];
    sim.on((e) => events.push(e.type));
    ticks(sim, 120);
    expect(sim.state).toBe("crashed");
  });

  it("jumping the gap lands on the next car", () => {
    const sim = fresh();
    freeze(sim);
    const z = sim.z;
    sim.entities = [
      { id: 1, kind: "train", lane: 1, z: z + 5, len: 20 },
      { id: 2, kind: "train", lane: 1, z: z + 5 + 20 + 3.5, len: 30 },
    ] as Entity[];
    place(sim, 1);
    sim.base = sim.y = ROOF;
    let jumped = false;
    ticks(sim, 150, () => {
      if (!jumped && sim.z > z + 12) {
        sim.input("jump");
        jumped = true;
      }
    });
    expect(sim.state).toBe("running");
    expect(sim.base).toBe(ROOF);
  });

  it("stepping off a roof into an empty lane drops safely to the track", () => {
    const sim = fresh();
    freeze(sim);
    const z = sim.z;
    sim.entities = [{ id: 1, kind: "train", lane: 1, z: z + 20, len: 50 }] as Entity[];
    place(sim, 1);
    sim.base = sim.y = ROOF;
    ticks(sim, 10);
    sim.input("left");
    ticks(sim, 90);
    expect(sim.state).toBe("running");
    expect(sim.base).toBe(0);
    expect(sim.y).toBe(0);
  });

  it("roof equipment collides at roof height (a vent you don't jump stops you)", () => {
    const sim = fresh();
    freeze(sim);
    const z = sim.z;
    sim.entities = [
      { id: 1, kind: "train", lane: 1, z: z + 20, len: 50 },
      { id: 2, kind: "low", lane: 1, z: z + 8, base: ROOF },
    ] as Entity[];
    place(sim, 1);
    sim.base = sim.y = ROOF;
    ticks(sim, 90);
    expect(sim.state).toBe("crashed");
  });

  it("runs go through different stage sequences", () => {
    const seqs = new Set<string>();
    let roofs = 0;
    let tunnels = 0;
    for (let s = 0; s < 12; s++) {
      const sim = new RunSimulation({ hearts: 1, seed: `seq-${s}`, provider: noQuestions, encounterSpacing: null });
      sim.z = 4000;
      (sim as unknown as { fillTrack(): void }).fillTrack();
      const kinds = sim.stages.map((st) => st.kind);
      roofs += kinds.filter((k) => k === "trainTop").length;
      tunnels += kinds.filter((k) => k === "tunnel").length;
      seqs.add(sim.stages.map((st) => `${st.kind}@${Math.round(st.z0 / 100)}`).join(","));
    }
    expect(roofs).toBeGreaterThan(12);
    expect(tunnels).toBeGreaterThan(12);
    expect(seqs.size).toBe(12);
  });
});
