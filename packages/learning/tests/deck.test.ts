import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import type { Question } from "@app/contracts";
import { DeckProvider, QuestionDeck, type DeckStorage } from "../src";

const TOPICS = ["civics", "math", "english", "filipino", "science", "logic"];
const mk = (id: string, topicId: string, long = false): Question => ({
  id,
  reviewerId: "r",
  topicId,
  topicPath: ["S", topicId],
  type: "mcq_single",
  difficulty: 2,
  prompt: `Question ${id}?`,
  choices: long
    ? [
        { id: "a", text: "a very long answer choice that is far too long for a lane" },
        { id: "b", text: "another very long answer choice that is far too long here" },
      ]
    : [
        { id: "a", text: "Alpha" },
        { id: "b", text: "Beta" },
        { id: "c", text: "Gamma" },
        { id: "d", text: "Delta" },
      ],
  answer: { choiceIds: ["a"] },
  explanation: "",
  origin: "user",
  sources: [],
  validationStatus: "validated",
  approvalStatus: "approved",
  version: 1,
  createdAt: "",
  updatedAt: "",
});
const pool = (n: number) => Array.from({ length: n }, (_, i) => mk(`q${i}`, TOPICS[i % TOPICS.length]!));
const memory = (): DeckStorage & { map: Map<string, string> } => {
  const map = new Map<string, string>();
  return { map, get: (k) => map.get(k) ?? null, set: (k, v) => void map.set(k, v) };
};
/** a fresh deck object per run, on the same storage: exactly what an app restart looks like */
function simulateRuns(storage: DeckStorage, questions: Question[], runs: number, perRun: number): string[][] {
  const topic = new Map(questions.map((q) => [q.id, q.topicId]));
  const out: string[][] = [];
  for (let r = 0; r < runs; r++) {
    const deck = new QuestionDeck(storage, "deck");
    deck.sync(questions.map((q) => q.id));
    const run: string[] = [];
    for (let i = 0; i < perRun; i++) run.push(deck.draw(() => true, () => 1, (id) => topic.get(id)!)!);
    out.push(run);
  }
  return out;
}
const stats: Record<string, unknown> = {};

describe("question deck: randomised selection across runs and restarts", () => {
  const N = 150;
  const qs = pool(N);
  const topic = new Map(qs.map((q) => [q.id, q.topicId]));

  it("draws from the whole pool and never repeats a question until the pass is used up", () => {
    const runs = simulateRuns(memory(), qs, 30, 10).flat(); // 300 draws = exactly two passes
    const first = runs.slice(0, N);
    const second = runs.slice(N);
    expect(new Set(first).size).toBe(N);
    expect(new Set(second).size).toBe(N);
    stats.coverage = { pool: N, draws: runs.length, distinctFirstPass: new Set(first).size, distinctSecondPass: new Set(second).size };
  });

  it("serves every question about equally often over many runs", () => {
    const draws = simulateRuns(memory(), qs, 200, 10).flat(); // 2000 draws
    const count = new Map<string, number>();
    for (const id of draws) count.set(id, (count.get(id) ?? 0) + 1);
    const c = [...count.values()];
    expect(count.size).toBe(N);
    expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(1); // 13 or 14 each
    stats.frequency = { draws: draws.length, expectedPerQuestion: +(draws.length / N).toFixed(2), min: Math.min(...c), max: Math.max(...c) };
  });

  it("never repeats the same sequence: run openings and question pairs are all different", () => {
    const runs = simulateRuns(memory(), qs, 200, 10);
    const openings = new Set(runs.map((r) => r.slice(0, 4).join(">")));
    expect(openings.size).toBe(runs.length);
    const pairs = new Map<string, number>();
    const flat = runs.flat();
    for (let i = 1; i < flat.length; i++) pairs.set(`${flat[i - 1]}>${flat[i]}`, (pairs.get(`${flat[i - 1]}>${flat[i]}`) ?? 0) + 1);
    const maxPair = Math.max(...pairs.values());
    // 2000 draws over 22 350 possible ordered pairs: pure chance (Poisson, λ ≈ 0.09) gives about 2.7
    // pairs seen 3 times and ~0.06 seen 4+ times. A rotation would show hundreds of repeated pairs.
    const lambda = (flat.length - 1) / (N * (N - 1));
    const expected3 = N * (N - 1) * (Math.pow(lambda, 3) / 6);
    const seen3 = [...pairs.values()].filter((k) => k >= 3).length;
    expect(seen3).toBeLessThan(expected3 * 4 + 4);
    expect(maxPair).toBeLessThanOrEqual(5);
    // consecutive runs share almost nothing (they're drawn from different parts of the pass)
    let overlap = 0;
    for (let r = 1; r < runs.length; r++) overlap += runs[r]!.filter((id) => runs[r - 1]!.includes(id)).length;
    expect(overlap / (runs.length - 1)).toBeLessThan(0.5);
    stats.sequences = { runs: runs.length, distinctOpenings: openings.size, distinctPairs: pairs.size, mostRepeatedPair: maxPair, pairsSeen3Times: seen3, chanceExpects: +expected3.toFixed(2), meanOverlapWithPreviousRun: +(overlap / (runs.length - 1)).toFixed(3) };
  });

  it("topic order is unpredictable (no fixed category cycle) and rarely repeats a topic back to back", () => {
    const flat = simulateRuns(memory(), qs, 200, 10).flat().map((id) => topic.get(id)!);
    const trans = new Map<string, Map<string, number>>();
    for (let i = 1; i < flat.length; i++) {
      const m = trans.get(flat[i - 1]!) ?? new Map<string, number>();
      m.set(flat[i]!, (m.get(flat[i]!) ?? 0) + 1);
      trans.set(flat[i - 1]!, m);
    }
    // conditional entropy of the next topic given the previous one (max log2(6) = 2.585 bits)
    let h = 0;
    let total = 0;
    for (const m of trans.values()) {
      const n = [...m.values()].reduce((a, b) => a + b, 0);
      total += n;
      let hh = 0;
      for (const k of m.values()) hh -= (k / n) * Math.log2(k / n);
      h += hh * n;
    }
    h /= total;
    let same = 0;
    for (let i = 1; i < flat.length; i++) if (flat[i] === flat[i - 1]) same++;
    expect(h).toBeGreaterThan(2.0); // a fixed cycle would be 0 bits
    expect(same / (flat.length - 1)).toBeLessThan(1 / 6); // below chance: topics alternate
    stats.topics = { nextTopicEntropyBits: +h.toFixed(3), maxPossibleBits: +Math.log2(6).toFixed(3), sameTopicBackToBack: +(same / (flat.length - 1)).toFixed(3), chance: +(1 / 6).toFixed(3) };
  });

  it("history survives an app restart: a new deck on the same storage carries on the pass", () => {
    const storage = memory();
    const before = simulateRuns(storage, qs, 4, 10).flat(); // 40 questions, then the app "restarts"
    const after = simulateRuns(storage, qs, 11, 10).flat().slice(0, N - before.length);
    expect(after.filter((id) => before.includes(id))).toEqual([]);
    expect(new Set([...before, ...after]).size).toBe(N);
    stats.restart = { beforeRestart: before.length, afterRestart: after.length, repeatsAcrossRestart: 0 };
  });

  it("reshuffles after exhaustion without replaying what was just seen", () => {
    const storage = memory();
    const flat = simulateRuns(storage, qs, 45, 10).flat(); // three passes
    let worst = 0;
    for (const p of [1, 2]) {
      const lastOfPrev = flat.slice(p * N - 30, p * N);
      const opening = flat.slice(p * N, p * N + Math.floor(N / 2) - 5);
      worst = Math.max(worst, opening.filter((id) => lastOfPrev.includes(id)).length);
      // each new pass is a different order, not the old list again
      const prev = flat.slice((p - 1) * N, p * N);
      const cur = flat.slice(p * N, (p + 1) * N);
      // chance alone puts ~1 question in the same slot as last pass (Poisson λ = 1); a replayed list would be 150
      expect(cur.filter((id, i) => prev[i] === id).length).toBeLessThan(9);
    }
    expect(worst).toBe(0);
    stats.reshuffle = { passes: 3, lastThirtyInNextPassOpening: worst };
  });

  it("new questions join at random places; removed ones are never served", () => {
    const storage = memory();
    simulateRuns(storage, qs, 2, 10);
    const extra = [...qs.slice(10), mk("new-1", "math"), mk("new-2", "logic")];
    const rest = simulateRuns(storage, extra, 15, 10).flat();
    expect(rest).toContain("new-1");
    expect(rest).toContain("new-2");
    expect(rest.some((id) => ["q0", "q1", "q2"].includes(id))).toBe(false);
  });

  it("the run provider gives gates only lane-sized questions and still draws the rest for doors", () => {
    const mixed = [...pool(30), ...Array.from({ length: 10 }, (_, i) => mk(`long${i}`, "civics", true))];
    const deck = new QuestionDeck(memory(), "deck");
    const p = new DeckProvider(deck, mixed, () => {});
    const gates = Array.from({ length: 30 }, () => p.next({ encounter: "gate", gateOnly: true })!.id);
    expect(gates.every((id) => id.startsWith("q"))).toBe(true);
    expect(new Set(gates).size).toBe(30);
    const doors = Array.from({ length: 10 }, () => p.next({ encounter: "door", gateOnly: false })!.id);
    expect(doors.filter((id) => id.startsWith("long")).length).toBe(10);
  });

  it("writes the statistics", () => {
    mkdirSync("test-results", { recursive: true });
    writeFileSync("test-results/question-deck-stats.json", JSON.stringify(stats, null, 2));
    console.log(JSON.stringify(stats, null, 2));
  });
});
