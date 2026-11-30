import { describe, expect, it } from "vitest";
import type { QuestionProvider } from "@app/contracts";
import { RunSimulation } from "../src/sim/simulation";
import { DISTRICT_LEN } from "../src/sim/stages";
import { RouteProfile } from "../src/view/curve";

const noQuestions: QuestionProvider = { next: () => null };

describe("districts", () => {
  it("each run visits the districts in its own order, never the same one twice in a row, starting in the Rail District", () => {
    const orders = new Set<string>();
    for (let s = 0; s < 20; s++) {
      const sim = new RunSimulation({ hearts: 1, seed: `d-${s}`, provider: noQuestions, encounterSpacing: null });
      const seq = Array.from({ length: 9 }, (_, i) => sim.districtAt(i * DISTRICT_LEN + 1));
      expect(seq[0]).toBe("rail");
      for (let i = 1; i < seq.length; i++) expect(seq[i], seq.join(",")).not.toBe(seq[i - 1]);
      expect(new Set(seq.slice(0, 5)).size).toBe(4); // all four within the first five districts
      orders.add(seq.join(","));
    }
    expect(orders.size).toBeGreaterThan(12);
  });
  it("districts have their own gameplay: far more trains in the Freight Yards than in Chinatown", () => {
    const count: Record<string, { trains: number; m: number }> = {};
    for (let s = 0; s < 10; s++) {
      const sim = new RunSimulation({ hearts: 1, seed: `dt-${s}`, provider: noQuestions, encounterSpacing: null });
      sim.z = 6000;
      (sim as unknown as { fillTrack(): void }).fillTrack();
      for (const e of sim.entities) {
        if (e.kind !== "train" || sim.stageAt(e.z) === "trainTop") continue;
        const d = sim.districtAt(e.z);
        (count[d] ??= { trains: 0, m: 0 }).trains++;
      }
      for (let z = 0; z < 6000; z += 10) (count[sim.districtAt(z)] ??= { trains: 0, m: 0 }).m += 10;
    }
    const per = (d: string) => count[d]!.trains / (count[d]!.m / 1000);
    expect(per("yards")).toBeGreaterThan(per("chinatown") * 1.8);
  });
});

describe("route profile", () => {
  it("mixes straights, gentle turns both ways and slopes, without exaggerated curvature", () => {
    const r = new RouteProfile("route-test");
    let straight = 0, left = 0, right = 0, down = 0, up = 0, maxSide = 0, maxDown = 0;
    for (let z = 0; z < 30000; z += 5) {
      const [d, s] = r.at(z);
      if (Math.abs(s) < 1e-5 && d > 0.0003 && d < 0.0006) straight += 5;
      if (s < -0.0005) left += 5;
      if (s > 0.0005) right += 5;
      if (d > 0.0011) down += 5;
      if (d < 0) up += 5;
      maxSide = Math.max(maxSide, Math.abs(s));
      maxDown = Math.max(maxDown, Math.abs(d));
    }
    console.log({ straight, left, right, down, up, maxSide, maxDown });
    expect(straight / 30000).toBeGreaterThan(0.35);
    expect(left).toBeGreaterThan(1500);
    expect(right).toBeGreaterThan(1500);
    expect(down).toBeGreaterThan(800);
    expect(up).toBeGreaterThan(800);
    expect(maxSide).toBeLessThanOrEqual(0.0012);
    expect(maxDown).toBeLessThanOrEqual(0.00161);
  });
});
