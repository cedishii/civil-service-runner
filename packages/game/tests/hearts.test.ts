import { describe, expect, it } from "vitest";
import type { AnswerInput, GameQuestion, QuestionProvider, QuestionRequest } from "@app/contracts";
import { RunSimulation } from "../src/sim/simulation";
import { BOOST_SEC, MAX_HEARTS, QUIZ_PACE, speedAt } from "../src/sim/constants";

const noQuestions: QuestionProvider = { next: () => null };
const run = (sim: RunSimulation, sec: number, each?: () => void) => {
  for (let i = 0; i < sec * 60; i++) {
    each?.();
    sim.tick();
  }
};
const OBSTACLES = ["low", "high", "wall", "cart", "train", "minor"];
const clearObstacles = (sim: RunSimulation) => (sim.entities = sim.entities.filter((e) => !OBSTACLES.includes(e.kind)));

function question(id: string, correctIndex = 0): GameQuestion {
  return {
    id,
    type: "mcq_single",
    prompt: `Q ${id}`,
    choices: [0, 1, 2].map((i) => ({ id: `c${i}`, text: `C${i}` })),
    topicLabel: "T",
    timeAllowanceSec: 6,
    gateEligible: true,
    check(a: AnswerInput) {
      const correct = a.kind === "choice" && a.choiceIds[0] === `c${correctIndex}`;
      return { correct, correctAnswerText: "C0", explanation: "" };
    },
  };
}
class Provider implements QuestionProvider {
  n = 0;
  requests: QuestionRequest[] = [];
  next(req: QuestionRequest) {
    this.requests.push(req);
    return question(`q${this.n++}`);
  }
}

describe("hearts", () => {
  it("a run starts with 3 hearts; a crash costs one, knocks the obstacle over and the run goes on", () => {
    const sim = new RunSimulation({ seed: "h1", provider: noQuestions, encounterSpacing: null });
    expect(sim.hearts).toBe(MAX_HEARTS);
    sim.entities = [{ id: 1, kind: "wall", lane: 1, z: 4 }];
    sim.multiplier = 4;
    const events: string[] = [];
    sim.on((e) => events.push(e.type));
    run(sim, 1);
    expect(sim.state).toBe("running");
    expect(sim.hearts).toBe(2);
    expect(events).toContain("hit");
    expect(sim.multiplier).toBe(1); // a hit resets the multiplier
    expect(sim.collisions).toBe(1);
  });

  it("the last heart ends the run (and a revive gives two back)", () => {
    const sim = new RunSimulation({ seed: "h2", provider: noQuestions, encounterSpacing: null, startQuills: 500 });
    for (let k = 0; k < 3; k++) {
      sim.entities = [{ id: 10 + k, kind: "wall", lane: 1, z: sim.z + 4 }];
      run(sim, 3);
    }
    expect(sim.hearts).toBe(0);
    expect(sim.state).toBe("crashed");
    expect(sim.revive()).toBe(true);
    expect(sim.hearts).toBe(2);
  });

  it("hitting a long train shoves you into an open lane instead of deleting the train", () => {
    const sim = new RunSimulation({ seed: "h3", provider: noQuestions, encounterSpacing: null });
    sim.entities = [{ id: 1, kind: "train", lane: 1, z: 15, len: 20 }];
    run(sim, 1.5);
    expect(sim.state).toBe("running");
    expect(sim.hearts).toBe(2);
    expect(sim.lane).not.toBe(1);
    expect(sim.entities.some((e) => e.kind === "train")).toBe(true);
  });

  it("being caught by the patrol costs a heart, then they drop back", () => {
    const sim = new RunSimulation({ seed: "h4", provider: noQuestions, encounterSpacing: null });
    sim.entities = [{ id: 1, kind: "minor", lane: 1, z: 3 }];
    run(sim, 0.5);
    expect(sim.chaser).toBeGreaterThan(0);
    sim.entities = [{ id: 2, kind: "minor", lane: 1, z: sim.z + 3 }];
    run(sim, 0.7);
    expect(sim.state).toBe("running");
    expect(sim.hearts).toBe(2);
    expect(sim.chaser).toBe(0);
  });

  it("missing a corner in the ruins costs a heart and you carry on round it", () => {
    const sim = new RunSimulation({ seed: "h5", provider: noQuestions, encounterSpacing: null, mode: "temple" });
    let guard = 0;
    while (!sim.junctions.some((j) => j.resolved) && guard++ < 60 * 60) {
      clearObstacles(sim);
      sim.tick();
    }
    expect(sim.state).toBe("running");
    expect(sim.hearts).toBe(2);
    expect(sim.junctions.find((j) => j.resolved)!.turned).toBe(true);
  });

  it("a heart pickup wins a heart back (coins when every heart is full)", () => {
    const sim = new RunSimulation({ seed: "h6", provider: noQuestions, encounterSpacing: null });
    sim.hearts = 1;
    sim.entities = [{ id: 1, kind: "heart", lane: 1, z: 3 }];
    run(sim, 0.5);
    expect(sim.hearts).toBe(2);
    const full = new RunSimulation({ seed: "h7", provider: noQuestions, encounterSpacing: null });
    full.entities = [{ id: 1, kind: "heart", lane: 1, z: 3 }];
    run(full, 0.5);
    expect(full.hearts).toBe(3);
    expect(full.quills).toBe(15);
  });
});

describe("right answers: a heart back, the multiplier and a dash", () => {
  it("a correct gate heals, raises the multiplier and gives a dash that smashes small obstacles", () => {
    const provider = new Provider();
    const sim = new RunSimulation({ seed: "b1", provider, encounterSpacing: [60, 60] });
    sim.hearts = 2;
    sim.input("left"); // lane 0 = choice 0 = correct
    const events: string[] = [];
    sim.on((e) => events.push(e.type));
    let boostSpeed = 0;
    let guard = 0;
    while (!events.includes("boost") && guard++ < 60 * 120) {
      clearObstacles(sim);
      sim.tick();
    }
    expect(sim.hearts).toBe(3);
    expect(sim.multiplier).toBe(2);
    expect(sim.boostT).toBeGreaterThan(BOOST_SEC - 0.1);
    // a barrier straight ahead during the dash is smashed, not a hit
    sim.entities = [{ id: 999, kind: "low", lane: sim.lane, z: sim.z + 4 }];
    run(sim, 0.4, () => (boostSpeed = Math.max(boostSpeed, sim.speed)));
    expect(events).toContain("smash");
    expect(sim.hearts).toBe(3);
    expect(boostSpeed).toBeGreaterThan(speedAt(sim.z) * 1.2);
    run(sim, 2);
    expect(sim.boostT).toBe(0);
  });
});

describe("quiz pace (chosen before the run)", () => {
  const gatesIn = (pace: "easy" | "normal" | "hard", metres: number) => {
    const provider = new Provider();
    const sim = new RunSimulation({ seed: `pace-${pace}`, provider, quizPace: pace });
    sim.z = metres;
    (sim as unknown as { fillTrack(): void }).fillTrack();
    return { sim, provider, count: sim.encounters.length };
  };
  it("easy asks a few, normal is the classic mix, hard asks quick questions every ~10 s", () => {
    const easy = gatesIn("easy", 3000);
    const normal = gatesIn("normal", 3000);
    const hard = gatesIn("hard", 3000);
    expect(easy.count).toBeLessThan(normal.count);
    expect(hard.count).toBeGreaterThan(normal.count); // normal counts each gate of a gauntlet
    expect(hard.count).toBeGreaterThan(easy.count * 2);
    // hard gates are quick-fire answer gates only: no stops that pause the run
    expect(hard.sim.encounters.every((e) => e.kind === "gate")).toBe(true);
    expect(hard.provider.requests.every((r) => r.quick)).toBe(true);
    // ~ every 10 s at cruising speed
    const zs = hard.sim.encounters.map((e) => e.z);
    const gaps = zs.slice(1).map((z, i) => z - zs[i]!);
    const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
    expect(mean / speedAt(1500)).toBeGreaterThan(6);
    expect(mean / speedAt(1500)).toBeLessThan(13);
    // the next question never shows before the last gate is passed
    expect(Math.min(...gaps)).toBeGreaterThan(QUIZ_PACE.hard.prompt);
  });
  it("hard keeps obstacles between questions (only a short run-in is clear)", () => {
    const { sim } = gatesIn("hard", 2000);
    const obstacles = sim.entities.filter((e) => ["low", "high", "wall", "cart", "train"].includes(e.kind));
    const gates = sim.encounters.map((e) => e.z);
    // obstacles inside the 120 m reading distance of a gate (beyond its clear run-in)
    const busy = gates.filter((g) => obstacles.some((o) => o.z < g - 40 && o.z > g - QUIZ_PACE.hard.prompt));
    expect(busy.length).toBeGreaterThan(gates.length / 3);
    // and the last 35 m before every gate are clear
    for (const g of gates) expect(obstacles.some((o) => o.z > g - 35 && o.z < g + 2)).toBe(false);
  });
});
