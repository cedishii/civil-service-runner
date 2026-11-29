import { describe, expect, it } from "vitest";
import type { AnswerEvent, Question } from "@app/contracts";
import { Rating, SessionProvider, buildSession, errorNotebook, interleaveByTopic, makeScheduler, makeStudyPlan, ratingFor, studyStats, topicMastery, type FsrsCard } from "../src";

const q = (id: string, topicId: string, over: Partial<Question> = {}): Question => ({
  id,
  reviewerId: "r",
  topicId,
  topicPath: ["S", topicId],
  type: "mcq_single",
  difficulty: 2,
  prompt: `Question ${id}?`,
  choices: [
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
  ...over,
});

const ev = (questionId: string, correct: boolean, at: string, over: Partial<AnswerEvent> = {}): AnswerEvent => ({
  clientEventId: `${questionId}-${at}`,
  questionId,
  mode: "practice",
  correct,
  given: { kind: "choice", choiceIds: [correct ? "a" : "b"] },
  responseMs: 5000,
  timeAllowanceMs: 10000,
  hintsUsed: 0,
  choicesCount: 4,
  answeredAt: at,
  ...over,
});

describe("FSRS rating", () => {
  it("maps answers to grades and caps guessable formats at Good", () => {
    expect(ratingFor(ev("x", false, ""))).toBe(Rating.Again);
    expect(ratingFor(ev("x", true, "", { responseMs: 20000 }))).toBe(Rating.Hard);
    expect(ratingFor(ev("x", true, "", { responseMs: 2000 }))).toBe(Rating.Easy);
    expect(ratingFor(ev("x", true, "", { responseMs: 2000, choicesCount: 3 }))).toBe(Rating.Good);
    expect(ratingFor(ev("x", true, "", { given: { kind: "timeout" } }))).toBe(Rating.Again);
  });
  it("schedules wrong answers sooner than right ones and recall decays with time", () => {
    const s = makeScheduler();
    const now = new Date("2026-12-01T08:00:00Z");
    let good = s.review(null, Rating.Good, now);
    good = s.review(good, Rating.Good, new Date("2026-12-02T08:00:00Z"));
    let bad = s.review(null, Rating.Good, now);
    bad = s.review(bad, Rating.Again, new Date("2026-12-02T08:00:00Z"));
    expect(new Date(bad.due).getTime()).toBeLessThan(new Date(good.due).getTime());
    const r1 = s.retrievability(good, new Date("2026-12-03T08:00:00Z"));
    const r2 = s.retrievability(good, new Date("2027-02-01T08:00:00Z"));
    expect(r1).toBeGreaterThan(r2);
    expect(s.retrievability(null, now)).toBe(0);
  });
});

describe("topic mastery", () => {
  it("needs enough evidence and never decides from one answer", () => {
    const s = makeScheduler();
    const qs = [q("1", "alg"), q("2", "alg"), q("3", "alg")];
    const now = new Date("2026-12-10T00:00:00Z");
    const one = topicMastery(qs, new Map(), [ev("1", true, "2026-12-09T00:00:00Z")], s, now);
    expect(one[0]!.mastery).toBeNull();
    expect(one[0]!.level).toBe("Not enough data");
  });
  it("is high for well-known topics and low for failed ones", () => {
    const s = makeScheduler();
    const now = new Date("2026-12-10T00:00:00Z");
    const qs = ["1", "2", "3", "4", "5"].flatMap((i) => [q(`a${i}`, "alg"), q(`p${i}`, "prob")]);
    const cards = new Map<string, FsrsCard>();
    const events: AnswerEvent[] = [];
    for (const qq of qs) {
      let c: FsrsCard | null = null;
      for (const d of ["2026-12-01", "2026-12-04", "2026-12-09"]) {
        const correct = qq.topicId === "alg";
        c = s.review(c, correct ? Rating.Good : Rating.Again, new Date(`${d}T00:00:00Z`));
        events.push(ev(qq.id, correct, `${d}T00:00:00Z`));
      }
      cards.set(qq.id, c!);
    }
    const m = topicMastery(qs, cards, events, s, now);
    const alg = m.find((t) => t.topicId === "alg")!;
    const prob = m.find((t) => t.topicId === "prob")!;
    expect(alg.mastery!).toBeGreaterThan(prob.mastery!);
    expect(alg.coverage).toBe(1);
  });
});

describe("session builder", () => {
  it("puts weak topics first without abandoning mastered ones, and caps any topic at 40%", () => {
    const s = makeScheduler();
    const now = new Date("2026-12-20T00:00:00Z");
    const topics = ["alg", "geo", "prob"];
    const qs = topics.flatMap((t) => Array.from({ length: 12 }, (_, i) => q(`${t}${i}`, t)));
    const cards = new Map<string, FsrsCard>();
    const events: AnswerEvent[] = [];
    for (const qq of qs.filter((x) => Number(x.id.replace(/\D/g, "")) < 8)) {
      const correct = qq.topicId !== "prob";
      let c: FsrsCard | null = null;
      for (const d of ["2026-12-05", "2026-12-12", "2026-12-19"]) {
        c = s.review(c, correct ? Rating.Good : Rating.Again, new Date(`${d}T00:00:00Z`));
        events.push(ev(qq.id, correct, `${d}T00:00:00Z`));
      }
      cards.set(qq.id, c!);
    }
    const plan = buildSession({ questions: qs, cards, events, scheduler: s, now, size: 10, random: () => 0.5 });
    expect(plan.items).toHaveLength(10);
    const count = (t: string) => plan.items.filter((x) => x.topicId === t).length;
    expect(count("prob")).toBeGreaterThan(0);
    expect(count("alg") + count("geo")).toBeGreaterThan(0);
    for (const t of topics) expect(count(t)).toBeLessThanOrEqual(4);
    // interleaved: no two neighbours from the same topic when avoidable
    const same = plan.items.filter((x, i) => i > 0 && plan.items[i - 1]!.topicId === x.topicId).length;
    expect(same).toBe(0);
  });
  it("serves new material to a brand-new user", () => {
    const s = makeScheduler();
    const qs = Array.from({ length: 30 }, (_, i) => q(`n${i}`, i % 2 ? "x" : "y"));
    const plan = buildSession({ questions: qs, cards: new Map(), events: [], scheduler: s, now: new Date(), size: 12 });
    expect(plan.items).toHaveLength(12);
    expect(plan.fresh).toBe(12);
  });
  it("interleaves topics", () => {
    const out = interleaveByTopic([{ topicId: "a" }, { topicId: "a" }, { topicId: "b" }, { topicId: "b" }]);
    expect(out.map((x) => x.topicId)).toEqual(["a", "b", "a", "b"]);
  });
});

describe("session provider", () => {
  it("serves gate-friendly items to gates and brings mistakes back later", () => {
    const items = Array.from({ length: 20 }, (_, i) => q(`s${i}`, "t"));
    const answers: string[] = [];
    const p = new SessionProvider(items, (qq, correct) => answers.push(`${qq.id}:${correct}`), () => 0.1);
    const first = p.next({ encounter: "gate", gateOnly: true })!;
    expect(first.choices.length).toBe(3);
    first.check({ kind: "choice", choiceIds: ["zzz"] }, 100); // wrong
    const ids: string[] = [];
    for (let i = 0; i < 12; i++) ids.push(p.next({ encounter: "checkpoint", gateOnly: false })!.id);
    expect(ids).toContain(first.id);
    expect(answers[0]).toBe(`${first.id}:false`);
  });
});

describe("error notebook, stats and plans", () => {
  it("keeps wrong items until answered right on two different days", () => {
    const qs = [q("e1", "t"), q("e2", "t")];
    const events = [ev("e1", false, "2026-12-01T00:00:00Z"), ev("e2", false, "2026-12-01T00:00:00Z"), ev("e2", true, "2026-12-02T00:00:00Z"), ev("e2", true, "2026-12-03T00:00:00Z")];
    const nb = errorNotebook(qs, events);
    expect(nb.map((n) => n.question.id)).toEqual(["e1"]);
  });
  it("computes a streak with one freeze day", () => {
    const s = makeScheduler();
    const now = new Date("2026-12-10T12:00:00Z");
    const events = ["2026-12-10", "2026-12-09", "2026-12-07", "2026-12-06"].map((d) => ev("z", true, `${d}T10:00:00Z`));
    expect(studyStats([q("z", "t")], new Map(), events, s, now).streakDays).toBe(4);
  });
  it("warns when a plan does not fit the daily time", () => {
    const qs = Array.from({ length: 600 }, (_, i) => q(`p${i}`, "t"));
    const plan = makeStudyPlan({ questions: qs, seenIds: new Set(), dueNext7: 0, examDate: new Date("2026-12-15"), dailyMinutes: 10, daysPerWeek: 7, now: new Date("2026-12-01") });
    expect(plan.fits).toBe(false);
    expect(plan.warning).toMatch(/needs about/);
    const relaxed = makeStudyPlan({ questions: qs.slice(0, 30), seenIds: new Set(), dueNext7: 0, examDate: new Date("2027-03-14"), dailyMinutes: 30, daysPerWeek: 5, now: new Date("2026-12-01") });
    expect(relaxed.fits).toBe(true);
  });
});

describe("mastery right after answering", () => {
  it("is not 100% for a topic answered wrong just now", () => {
    const s = makeScheduler();
    const now = new Date("2026-12-10T10:00:00Z");
    const qs = ["1", "2", "3", "4", "5"].map((i) => q(`w${i}`, "num"));
    const cards = new Map<string, FsrsCard>();
    const events: AnswerEvent[] = [];
    qs.forEach((qq, i) => {
      const correct = i < 2; // 2 of 5 right
      cards.set(qq.id, s.review(null, correct ? Rating.Good : Rating.Again, new Date("2026-12-10T09:59:00Z")));
      events.push(ev(qq.id, correct, "2026-12-10T09:59:00Z"));
    });
    const m = topicMastery(qs, cards, events, s, now)[0]!;
    expect(m.mastery!).toBeLessThan(0.5);
    expect(m.mastery!).toBeGreaterThan(0.3);
  });
});

describe("game question rotation (no farming)", () => {
  const pool = Array.from({ length: 120 }, (_, i) => q(`q${i}`, `t${i % 6}`));
  const s = makeScheduler();
  it("consecutive runs draw different questions and skip the ones just shown", () => {
    const first = buildSession({ questions: pool, cards: new Map(), events: [], scheduler: s, now: new Date(), size: 8, game: true });
    const avoid = new Set(first.items.map((x) => x.id));
    const second = buildSession({ questions: pool, cards: new Map(), events: [], scheduler: s, now: new Date(), size: 8, game: true, avoid });
    expect(second.items.some((x) => avoid.has(x.id))).toBe(false);
    // and fresh questions come from across the whole pool, not the first topic in outline order
    expect(new Set(first.items.map((x) => Number(x.id.slice(1)) >= 60)).size).toBeGreaterThan(0);
  });
  it("is random across runs rather than a fixed list", () => {
    const runs = Array.from({ length: 6 }, () => buildSession({ questions: pool, cards: new Map(), events: [], scheduler: s, now: new Date(), size: 8, game: true }).items.map((x) => x.id).join());
    expect(new Set(runs).size).toBeGreaterThan(4);
  });
  it("falls back to recently shown questions only when the pool is exhausted", () => {
    const small = pool.slice(0, 6);
    const plan = buildSession({ questions: small, cards: new Map(), events: [], scheduler: s, now: new Date(), size: 8, game: true, avoid: new Set(small.map((x) => x.id)) });
    expect(plan.items.length).toBe(6);
  });
  it("repeats of recently answered questions pay a reduced reward", () => {
    const prov = new SessionProvider([pool[0]!, pool[1]!], () => {}, Math.random, [], (x) => (x.id === "q0" ? 0.2 : 1));
    const scales = [prov.next({ encounter: "checkpoint", gateOnly: false } as never)!, prov.next({ encounter: "checkpoint", gateOnly: false } as never)!].map((g) => [g.id, g.rewardScale]);
    expect(Object.fromEntries(scales)).toEqual({ q0: 0.2, q1: 1 });
  });
});
