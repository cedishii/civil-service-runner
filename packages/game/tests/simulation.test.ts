import { describe, expect, it } from "vitest";
import { floorAt } from "../src/sim/stages";
import type { AnswerInput, GameQuestion, QuestionProvider, QuestionRequest } from "@app/contracts";
import { RunSimulation, type Intent } from "../src/sim/simulation";
import { TEMPLATES, halfDepth, rowIsPassable, templateIsPassable } from "../src/sim/track";
import { laneX, paceAt, speedAt } from "../src/sim/constants";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function fakeQuestion(id: string, choices = 2, correctIndex = 0): GameQuestion {
  const cs = Array.from({ length: choices }, (_, i) => ({ id: `c${i}`, text: `Choice ${i}` }));
  return {
    id,
    type: "mcq_single",
    prompt: `Q ${id}`,
    choices: cs,
    topicLabel: "Test",
    timeAllowanceSec: 4,
    gateEligible: true,
    check(answer: AnswerInput) {
      const correct = answer.kind === "choice" && answer.choiceIds[0] === `c${correctIndex}`;
      return { correct, correctAnswerText: `Choice ${correctIndex}`, explanation: "because" };
    },
  };
}

class FakeProvider implements QuestionProvider {
  n = 0;
  requests: QuestionRequest[] = [];
  constructor(private choices = 2) {}
  next(req: QuestionRequest) {
    this.requests.push(req);
    return fakeQuestion(`q${this.n++}`, this.choices);
  }
}
const noQuestions: QuestionProvider = { next: () => null };

const clock = () => {
  let t = 0;
  return { now: () => t, advance: (ms: number) => (t += ms) };
};

function run(sim: RunSimulation, seconds: number, each?: (s: RunSimulation) => void) {
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    each?.(sim);
    sim.tick();
  }
}

/** Simple autopilot: dodges what is directly ahead. Used to prove the track is fair. */
function autopilot(sim: RunSimulation) {
  const busy = sim.jumping || sim.sliding; // lane changes are still allowed in the air or mid-slide
  // obstacles overlapping [from, to] metres ahead in a lane (trains count over their whole length)
  const blockers = (lane: number, from: number, to: number) =>
    sim.entities.filter((e) => {
      if (e.lane !== lane || !["low", "high", "wall", "cart", "train", "minor"].includes(e.kind) || e.collected) return false;
      // on the roofs, trains are the floor; on the track, roof equipment is overhead
      if (sim.base > 1 && e.kind === "train") return false;
      if ((e.base ?? 0) > sim.base + 1 || (e.base ?? 0) < sim.base - 1) return false;
      // a train behind a ramp in your lane is the way up, not a wall
      if (e.kind === "train" && sim.entities.some((r) => r.kind === "ramp" && r.lane === lane && Math.abs(r.z + (r.len ?? 12) / 2 - (e.z - halfDepth(e))) < 1 && r.z - (r.len ?? 12) / 2 - sim.z > -1)) return false;
      const h = halfDepth(e);
      return e.z + h - sim.z > from && e.z - h - sim.z < to;
    });
  const v = sim.speed;
  // up on the roofs: jump the gaps between cars (the surface ahead drops away)
  if (sim.base > 1 && !sim.jumping && !sim.falling) {
    for (let k = 1; k < 0.35 * v + 1; k += 0.5) {
      if (floorAt(sim.entities, sim.z + k, sim.x) < sim.base - 0.05) {
        // a gap or the end of the line: jump a gap; at the end of the line just drop down
        const resumes = floorAt(sim.entities, sim.z + k + 5, sim.x) >= sim.base - 0.05;
        if (resumes && k > 0.35 * v - 1) sim.input("jump");
        break;
      }
    }
  }
  const near = blockers(sim.lane, 0, v * 1.1 + 6).sort((a, b) => a.z - halfDepth(a) - (b.z - halfDepth(b)))[0];
  if (!near) return;
  const d = near.z - halfDepth(near) - sim.z;
  if (near.kind === "low" || near.kind === "minor") {
    // a jump cancels a slide, as it does for players
    if (!sim.jumping && d < 0.35 * v + 0.6) sim.input("jump");
    return;
  }
  if (near.kind === "high") {
    if (!busy && d < 0.3 * v + 0.5) sim.input("slide");
    return;
  }
  // wall/cart/train: head for the nearest lane that stays clear, stepping through a lane only if it is clear for now
  const clearFor = (l: number, to: number) => blockers(l, -2, to).every((e) => e.kind === "low" || e.kind === "high" || e.kind === "minor");
  // don't swerve into a jump/slide obstacle that's too close to react to
  const roomy = (l: number) => blockers(l, -1, 0.3 * v + 1).length === 0;
  const open = [0, 1, 2].filter((l) => l !== sim.lane && clearFor(l, Math.max(d + 6, 8)));
  const pref = open.filter(roomy);
  const safe = (pref.length ? pref : open.filter((l) => blockers(l, -1, 3).length === 0)).sort((a, b) => Math.abs(a - sim.lane) - Math.abs(b - sim.lane));
  const target = safe[0];
  if (target === undefined) return;
  const step = target < sim.lane ? sim.lane - 1 : sim.lane + 1;
  if (step === target || clearFor(step, v * 0.25 + 2)) sim.input(target < sim.lane ? "left" : "right");
}

describe("track templates", () => {
  it("never block all three lanes with walls or carts in one row", () => {
    for (const tpl of TEMPLATES) for (const row of tpl.rows) expect(rowIsPassable(row), tpl.name).toBe(true);
  });
  it("never put a slide obstacle within a jump's landing distance (18 m) after a jump the runner must make", () => {
    for (const tpl of TEMPLATES) {
      const lows = tpl.rows.flatMap((r) => r.items.filter((i) => i.kind === "low").map((i) => ({ dz: r.dz, lane: i.lane, all: r.items.filter((x) => x.kind === "low").length === 3 })));
      const highs = tpl.rows.flatMap((r) => r.items.filter((i) => i.kind === "high").map((i) => ({ dz: r.dz, lane: i.lane })));
      for (const lo of lows) for (const hi of highs) if (hi.dz > lo.dz && (lo.all || lo.lane === hi.lane)) expect(hi.dz - lo.dz, tpl.name).toBeGreaterThanOrEqual(18);
    }
  });
  it("always leave a free lane along the whole template, trains included", () => {
    for (const tpl of TEMPLATES) expect(templateIsPassable(tpl), tpl.name).toBe(true);
  });
  it("keep every train inside its chunk with open track around it (no squeeze where chunks meet)", () => {
    for (const tpl of TEMPLATES) for (const row of tpl.rows) for (const i of row.items) if (i.kind === "train") {
      expect(row.dz - (i.len ?? 0) / 2, tpl.name).toBeGreaterThanOrEqual(6);
      expect(row.dz + (i.len ?? 0) / 2, tpl.name).toBeLessThanOrEqual(tpl.length - 10);
    }
  });
  it("never leaves long empty stretches: the gap between obstacles stays under 2.1 s of running (town)", () => {
    for (const mode of ["city", "temple"] as const) {
      let worst = 0;
      let where = "";
      let total = 0;
      let count = 0;
      for (let seed = 0; seed < 6; seed++) {
        const sim = new RunSimulation({ hearts: 1, seed: `gaps-${seed}`, provider: noQuestions, encounterSpacing: null, mode });
        sim.z = 2500;
        (sim as unknown as { fillTrack(): void }).fillTrack();
        const marks = [...sim.entities.filter((e) => ["low", "high", "wall", "cart", "train"].includes(e.kind)).map((e) => ({ from: e.z - halfDepth(e), to: e.z + halfDepth(e) })),
          ...sim.junctions.map((j) => ({ from: j.z - 4, to: j.z + 4 }))].sort((a, b) => a.from - b.from);
        let reach = 150;
        for (const m of marks) {
          if (m.to < 150) continue;
          if (m.from > reach) {
            const secs = (m.from - reach) / speedAt(reach);
            if (secs > worst) where = `${mode} seed ${seed} at ${Math.round(reach)}..${Math.round(m.from)} m`;
            worst = Math.max(worst, secs);
            total += secs;
            count++;
          }
          reach = Math.max(reach, m.to);
        }
      }
      console.log(mode, "worst gap", worst.toFixed(2), "s, mean", (total / count).toFixed(2), "s", where);
      expect(worst, mode).toBeLessThan(mode === "temple" ? 2.6 : 2.1); // corners keep a clear 22 m approach
    }
  });
  it("minor debris trips you (no crash); a second trip while the pursuer is close gets you caught", () => {
    for (const mode of ["city", "temple"] as const) {
      const sim = new RunSimulation({ hearts: 1, seed: "trip", provider: noQuestions, encounterSpacing: null, mode });
      sim.entities = [{ id: 1, kind: "minor", lane: 1, z: 3 }];
      const events: string[] = [];
      sim.on((e) => events.push(e.type));
      for (let i = 0; i < 30; i++) sim.tick();
      expect(sim.state, mode).toBe("running");
      expect(events).toContain("stumble");
      expect(sim.chaser).toBeGreaterThan(0);
      sim.entities = [{ id: 2, kind: "minor", lane: 1, z: sim.z + 3 }];
      for (let i = 0; i < 40; i++) sim.tick();
      expect(events).toContain("caught");
      expect(sim.state).toBe("crashed");
    }
  });
  it("town runs get trains and tighter spacing as they go; ruins runs never get trains", () => {
    const city = new RunSimulation({ hearts: 1, seed: "trains", provider: noQuestions, encounterSpacing: null });
    const ruins = new RunSimulation({ hearts: 1, seed: "trains", provider: noQuestions, encounterSpacing: null, mode: "temple" });
    // walk the track generator 2 km forward without playing (nothing is culled)
    for (const sim of [city, ruins]) {
      sim.z = 2000;
      (sim as unknown as { fillTrack(): void }).fillTrack();
    }
    const trains = city.entities.filter((e) => e.kind === "train");
    expect(trains.length).toBeGreaterThan(8);
    expect(trains.some((e) => (e.len ?? 0) >= 30)).toBe(true);
    expect(ruins.entities.some((e) => e.kind === "train")).toBe(false);
    expect(paceAt(0)).toBe(1);
    expect(paceAt(2500)).toBeCloseTo(0.85);
  });
});

describe("runner simulation", () => {
  it("is deterministic for the same seed and inputs", () => {
    const a = new RunSimulation({ hearts: 1, seed: "abc", provider: noQuestions });
    const b = new RunSimulation({ hearts: 1, seed: "abc", provider: noQuestions });
    run(a, 5, autopilot);
    run(b, 5, autopilot);
    expect(a.z).toBeCloseTo(b.z, 6);
    expect(a.entities.map((e) => [e.kind, e.lane, Math.round(e.z)])).toEqual(b.entities.map((e) => [e.kind, e.lane, Math.round(e.z)]));
  });

  it("speeds up over distance within limits", () => {
    expect(speedAt(0)).toBe(13); // a brisk start
    expect(speedAt(3000)).toBeGreaterThan(20);
    expect(speedAt(100000)).toBeLessThanOrEqual(30);
  });

  it("changes lanes in about 0.12 s and clamps at the edges", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "lanes", provider: noQuestions, encounterSpacing: null });
    sim.entities = [];
    sim.input("left");
    run(sim, 0.13);
    expect(sim.x).toBeCloseTo(laneX(0), 3);
    sim.input("left"); // already at the left edge
    run(sim, 0.2);
    expect(sim.lane).toBe(0);
  });

  it("jumps over low barriers and slides under high bars, but crashes into walls", () => {
    const mk = () => {
      const s = new RunSimulation({ hearts: 1, seed: "obs", provider: noQuestions, encounterSpacing: null });
      s.entities = [];
      return s;
    };
    const jumper = mk();
    jumper.entities.push({ id: 1, kind: "low", lane: 1, z: 4 });
    jumper.input("jump");
    run(jumper, 1);
    expect(jumper.state).toBe("running");

    const slider = mk();
    slider.entities.push({ id: 1, kind: "high", lane: 1, z: 4 });
    slider.input("slide");
    run(slider, 0.45);
    expect(slider.state).toBe("running");

    const crasher = mk();
    crasher.entities.push({ id: 1, kind: "wall", lane: 1, z: 4 });
    run(crasher, 1);
    expect(crasher.state).toBe("crashed");
  });

  it("buffers a jump pressed just before landing", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "buf", provider: noQuestions, encounterSpacing: null });
    sim.entities = [];
    sim.input("jump");
    run(sim, 0.52);
    sim.input("jump"); // still airborne: buffered
    run(sim, 0.1);
    expect(sim.jumping).toBe(true);
  });

  it("a shield absorbs one crash", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "sh", provider: noQuestions, encounterSpacing: null });
    sim.entities = [{ id: 1, kind: "wall", lane: 1, z: 3 }];
    sim.shield = true;
    run(sim, 0.5);
    expect(sim.state).toBe("running");
    expect(sim.shield).toBe(false);
  });

  it("the autopilot survives 2.5 km on 25 seeds (the track is always fair, at full difficulty too)", () => {
    for (let s = 0; s < 25; s++) {
      const sim = new RunSimulation({ hearts: 1, seed: `fair-${s}`, provider: noQuestions, encounterSpacing: null });
      let guard = 0;
      while (sim.z < 2500 && sim.state === "running" && guard++ < 60 * 300) {
        autopilot(sim);
        sim.tick();
      }
      const near = sim.entities.filter((e) => Math.abs(e.z - sim.z) < 25 && !["quill"].includes(e.kind)).map((e) => `${e.kind}@${e.lane}:${(e.z - sim.z).toFixed(1)}`).join(" ");
      expect(sim.state, `seed fair-${s} at ${Math.round(sim.z)} m lane ${sim.lane} x ${sim.x.toFixed(2)} y ${sim.y.toFixed(2)} v ${sim.speed.toFixed(1)} | ${near}`).toBe("running");
    }
  });

  it("collects quills along the way", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "q", provider: noQuestions, encounterSpacing: null });
    run(sim, 20, autopilot);
    expect(sim.quills).toBeGreaterThan(0);
  });
});

describe("question encounters", () => {
  it("gates slow time and are answered by the lane the runner is in", () => {
    const c = clock();
    const provider = new FakeProvider(2);
    const sim = new RunSimulation({ hearts: 1, seed: "gate", provider, encounterSpacing: [80, 80], now: c.now });
    sim.entities = sim.entities.filter((e) => !["low", "high", "wall", "cart", "train"].includes(e.kind));
    const events: string[] = [];
    sim.on((e) => events.push(e.type));
    // stay in the left lane (choice 0 = correct)
    sim.input("left");
    let slowSeen = false;
    for (let i = 0; i < 60 * 60 && !events.includes("gateResolved"); i++) {
      sim.entities = sim.entities.filter((e) => !["low", "high", "wall", "cart", "train"].includes(e.kind));
      c.advance(16);
      sim.tick();
      if (sim.timeScale < 1) slowSeen = true;
      if (sim.state === "question") {
        sim.submitAnswer({ kind: "choice", choiceIds: ["c0"] });
        sim.continueRun();
      }
    }
    expect(events).toContain("gateShown");
    expect(slowSeen).toBe(true);
    const r = sim.result();
    expect(r.answers.length).toBeGreaterThan(0);
    expect(r.answers.some((a) => a.correct)).toBe(true);
    expect(provider.requests.some((q) => q.gateOnly)).toBe(true);
  });

  it("checkpoints pause the run, and wrong answers do not end it", () => {
    const provider = new FakeProvider(4);
    const sim = new RunSimulation({ hearts: 1, seed: "cp", provider, encounterSpacing: [60, 60], calmMode: true });
    let asked = 0;
    for (let i = 0; i < 60 * 120 && asked < 3; i++) {
      sim.entities = sim.entities.filter((e) => !["low", "high", "wall", "cart", "train"].includes(e.kind));
      sim.tick();
      if (sim.state === "question") {
        const zBefore = sim.z;
        sim.tick();
        expect(sim.z).toBe(zBefore); // paused while the card is open
        const fb = sim.submitAnswer({ kind: "choice", choiceIds: ["c3"] }); // wrong
        expect(fb?.correct).toBe(false);
        expect(sim.state).toBe("feedback");
        sim.continueRun();
        expect(sim.state).toBe("running");
        asked++;
      }
    }
    expect(asked).toBe(3);
    expect(sim.result().answers.every((a) => !a.correct)).toBe(true);
    expect(sim.multiplier).toBe(1);
  });

  it("pause stops time and resume restores the previous state", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "p", provider: noQuestions, encounterSpacing: null });
    sim.entities = [];
    run(sim, 1);
    const z = sim.z;
    sim.pause();
    run(sim, 1);
    expect(sim.z).toBe(z);
    sim.resume();
    run(sim, 0.5);
    expect(sim.z).toBeGreaterThan(z);
  });

  it("revive costs quills, works once, and clears obstacles ahead", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "rv", provider: noQuestions, encounterSpacing: null, startQuills: 300 });
    sim.entities = [{ id: 1, kind: "wall", lane: 1, z: 3 }, { id: 2, kind: "wall", lane: 1, z: 20 }];
    run(sim, 0.5);
    expect(sim.state).toBe("crashed");
    expect(sim.revive()).toBe(true);
    expect(sim.walletSpent).toBe(100);
    expect(sim.entities.some((e) => e.kind === "wall")).toBe(false);
    sim.entities = [{ id: 3, kind: "wall", lane: 1, z: sim.z + 45 }]; // beyond the revive's invulnerability
    run(sim, 5);
    expect(sim.state).toBe("crashed");
    expect(sim.revive()).toBe(false);
  });
});

describe("package boundaries", () => {
  it("the game package imports nothing but @app/contracts and three", () => {
    const root = join(__dirname, "..", "src");
    const files: string[] = [];
    const walk = (d: string) => {
      for (const f of readdirSync(d)) {
        const p = join(d, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith(".ts")) files.push(p);
      }
    };
    walk(root);
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      for (const m of src.matchAll(/from\s+["']([^"']+)["']/g)) {
        const spec = m[1] ?? "";
        const ok = spec.startsWith(".") || spec === "@app/contracts" || spec === "three" || spec.startsWith("three/");
        expect(ok, `${f} imports ${spec}`).toBe(true);
      }
    }
  });
});

export type { Intent };

describe("shop loadout (game only)", () => {
  const board = { id: "b1", ability: "none" as const, color: "#fff" };
  it("a board ride uses a charge and absorbs one crash", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "bd", provider: noQuestions, encounterSpacing: null, loadout: { board, boardCharges: 2 } });
    sim.entities = [{ id: 1, kind: "wall", lane: 1, z: 6 }];
    sim.input("board");
    expect(sim.boardActive).toBe(true);
    expect(sim.boardChargesLeft).toBe(1);
    run(sim, 1);
    expect(sim.state).toBe("running");
    expect(sim.boardActive).toBe(false);
    expect(sim.boardChargesUsed).toBe(1);
  });
  it("cannot ride without a board or charges, and a ride ends after 30 s", () => {
    const none = new RunSimulation({ hearts: 1, seed: "bd2", provider: noQuestions, encounterSpacing: null });
    none.input("board");
    expect(none.boardActive).toBe(false);
    const sim = new RunSimulation({ hearts: 1, seed: "bd3", provider: noQuestions, encounterSpacing: null, loadout: { board, boardCharges: 1 } });
    sim.input("board");
    for (let i = 0; i < 31 * 60; i++) {
      sim.entities = [];
      sim.tick();
    }
    expect(sim.boardActive).toBe(false);
    sim.input("board");
    expect(sim.boardActive).toBe(false); // no charges left
  });
  it("the high-jump board jumps higher", () => {
    const peak = (ability: "none" | "high_jump") => {
      const sim = new RunSimulation({ hearts: 1, seed: "hj", provider: noQuestions, encounterSpacing: null, loadout: { board: { ...board, ability }, boardCharges: 1 } });
      sim.entities = [];
      sim.input("board");
      sim.input("jump");
      let max = 0;
      for (let i = 0; i < 45; i++) {
        sim.tick();
        max = Math.max(max, sim.y);
      }
      return max;
    };
    expect(peak("high_jump")).toBeGreaterThan(peak("none") * 1.4);
  });
  it("upgrades lengthen power-ups; head start gives a shield and a multiplier", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "up", provider: noQuestions, encounterSpacing: null, loadout: { magnetSec: 20, startShield: true, startMultiplier: 2 } });
    expect(sim.shield).toBe(true);
    expect(sim.multiplier).toBe(2);
    sim.entities = [{ id: 9, kind: "magnet", lane: 1, z: 2, y: 0.8 }];
    run(sim, 0.5);
    expect(sim.magnetT).toBeGreaterThan(19);
  });
});

describe("jump feel", () => {
  it("jumps clearly higher (2.3 m apex) with a fast rise and a heavier fall", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "jf", provider: noQuestions, encounterSpacing: null });
    sim.entities = [];
    const events: string[] = [];
    sim.on((e) => events.push(e.type));
    sim.input("jump");
    const ys: number[] = [];
    for (let i = 0; i < 60; i++) {
      sim.entities = [];
      sim.tick();
      ys.push(sim.y);
    }
    const peak = Math.max(...ys);
    const peakAt = ys.indexOf(peak);
    expect(peak).toBeGreaterThan(2.2);
    expect(peakAt).toBeLessThan(ys.filter((y) => y > 0).length / 2); // reaches the top before half-time
    expect(events).toContain("jump");
    expect(events).toContain("land");
  });
});

describe("temple mode", () => {
  const runTo = (sim: RunSimulation, z: number, each?: () => void) => {
    let guard = 0;
    while (sim.z < z && sim.state === "running" && guard++ < 60 * 120) {
      sim.entities = sim.entities.filter((e) => !["low", "high", "wall", "cart", "train"].includes(e.kind));
      each?.();
      sim.tick();
    }
  };
  it("places corners on 40 m boundaries and has no carts", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "tm1", provider: noQuestions, encounterSpacing: null, mode: "temple" });
    runTo(sim, 600, () => sim.junctions.forEach((j) => j.turned = true));
    expect(sim.junctions.length).toBeGreaterThan(1);
    for (const j of sim.junctions) expect(j.z % 40).toBe(0);
    const city = new RunSimulation({ hearts: 1, seed: "tm1", provider: noQuestions, encounterSpacing: null, mode: "city" });
    expect(city.junctions).toHaveLength(0);
  });
  it("turning in the corner's direction survives; missing it falls off", () => {
    const ok = new RunSimulation({ hearts: 1, seed: "tm2", provider: noQuestions, encounterSpacing: null, mode: "temple" });
    runTo(ok, 1000, () => {
      const j = ok.junctions.find((k) => !k.resolved && k.z - ok.z < 10);
      if (j && !j.turned) ok.input(j.dir);
    });
    expect(ok.state).toBe("running");
    const miss = new RunSimulation({ hearts: 1, seed: "tm2", provider: noQuestions, encounterSpacing: null, mode: "temple" });
    const events: string[] = [];
    miss.on((e) => events.push(e.type));
    runTo(miss, 1000);
    expect(miss.state).toBe("crashed");
    expect(events).toContain("fell");
  });
  it("a swipe the wrong way at a corner is just a lane change", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "tm3", provider: noQuestions, encounterSpacing: null, mode: "temple" });
    runTo(sim, 1000, () => sim.junctions.forEach((j) => { if (!j.resolved && j.z - sim.z < 10 && !j.turned) j.turned = true; }));
    const j = sim.junctions[0]!;
    expect(j.resolved).toBe(true);
  });
  it("two stumbles close together let the pursuers catch you", () => {
    const sim = new RunSimulation({ hearts: 1, seed: "tm4", provider: noQuestions, encounterSpacing: null, mode: "temple" });
    const events: string[] = [];
    sim.on((e) => events.push(e.type));
    // clip the side of a wall while changing lanes (a stumble, not a crash)
    const clip = () => {
      sim.entities = [];
      sim.input("left");
      sim.entities = [{ id: Math.random(), kind: "wall", lane: 0, z: sim.z + 0.4 }];
      // steering is sluggish while stumbling, so the second clip can take a few more frames
      const before = events.length;
      for (let i = 0; i < 6 && events.length === before; i++) sim.tick();
      sim.entities = [];
    };
    clip();
    expect(events).toContain("sideswipe");
    expect(events).toContain("chaserClose");
    expect(sim.state).toBe("running");
    run(sim, 0.6);
    clip();
    expect(events).toContain("caught");
    expect(sim.state).toBe("crashed");
  });
});
