import { createEmptyCard, fsrs, generatorParameters, Rating, State, type Card, type Grade } from "ts-fsrs";
import type { AnswerEvent, AnswerInput, Choice, GameQuestion, Question, QuestionProvider, QuestionRequest } from "@app/contracts";
import { toGameQuestion } from "@app/questions";

export { State, Rating };
export type FsrsCard = Card;
export type { Grade };

// ---------- FSRS ----------

export interface SchedulerOptions {
  targetRetention?: number; // 0.8 – 0.95
}

export function makeScheduler(opts: SchedulerOptions = {}) {
  const params = generatorParameters({ request_retention: opts.targetRetention ?? 0.9, enable_fuzz: false });
  const f = fsrs(params);
  const decay = Math.abs(Number(params.w[20] ?? 0.5)) || 0.5;
  const factor = Math.pow(0.9, -1 / decay) - 1;
  return {
    newCard: (now: Date) => createEmptyCard(now),
    review(card: Card | null, rating: Grade, now: Date): Card {
      return f.next(card ?? createEmptyCard(now), now, rating).card;
    },
    /** Predicted probability of recall now (FSRS-6 forgetting curve). New cards → 0. */
    retrievability(card: Card | null | undefined, now: Date): number {
      if (!card || card.state === State.New || !card.last_review || card.stability <= 0) return 0;
      const days = Math.max(0, (now.getTime() - new Date(card.last_review).getTime()) / 86_400_000);
      return Math.pow(1 + (factor * days) / card.stability, -decay);
    },
  };
}
export type Scheduler = ReturnType<typeof makeScheduler>;

/**
 * Maps an answer to an FSRS grade (LEARNING_SYSTEM §2).
 * Guessable formats (true/false, gates with ≤3 choices) are capped at Good.
 */
export function ratingFor(e: Pick<AnswerEvent, "correct" | "responseMs" | "timeAllowanceMs" | "hintsUsed" | "choicesCount" | "given">): Grade {
  if (!e.correct || e.given.kind === "skip" || e.given.kind === "timeout") return Rating.Again;
  const allowance = e.timeAllowanceMs ?? 30_000;
  if (e.hintsUsed > 0 || e.responseMs > allowance * 1.5) return Rating.Hard;
  const guessable = e.choicesCount > 0 && e.choicesCount <= 3;
  if (!guessable && e.responseMs < allowance * 0.5) return Rating.Easy;
  return Rating.Good;
}

// ---------- mastery ----------

export interface TopicMastery {
  topicId: string;
  label: string;
  mastery: number | null; // null = not enough data
  coverage: number; // share of the topic's active questions seen
  attempts: number;
  distinctSeen: number;
  total: number;
  level: "Not started" | "Learning" | "Practising" | "Strong" | "Mastered" | "Not enough data";
}

export const MIN_ATTEMPTS = 5;
export const MIN_DISTINCT = 3;

export function topicMastery(
  questions: Question[],
  cards: Map<string, Card>,
  events: AnswerEvent[],
  scheduler: Scheduler,
  now: Date,
): TopicMastery[] {
  const byTopic = new Map<string, Question[]>();
  for (const q of questions) {
    const list = byTopic.get(q.topicId) ?? [];
    list.push(q);
    byTopic.set(q.topicId, list);
  }
  const attemptsByQ = new Map<string, number>();
  const lastCorrect = new Map<string, { at: string; correct: boolean }>();
  for (const e of events) {
    attemptsByQ.set(e.questionId, (attemptsByQ.get(e.questionId) ?? 0) + 1);
    const prev = lastCorrect.get(e.questionId);
    if (!prev || e.answeredAt >= prev.at) lastCorrect.set(e.questionId, { at: e.answeredAt, correct: e.correct });
  }

  const out: TopicMastery[] = [];
  for (const [topicId, qs] of byTopic) {
    let wSum = 0;
    let rSum = 0;
    let attempts = 0;
    let distinct = 0;
    for (const q of qs) {
      const n = attemptsByQ.get(q.id) ?? 0;
      if (n === 0) continue;
      const tf = q.type === "true_false";
      attempts += tf ? n / 2 : n; // true/false counts as half evidence
      distinct++;
      const w = 1 + 0.25 * (q.difficulty - 1);
      wSum += w;
      // predicted recall counts only while the latest answer was right: a question you just
      // missed is not known yet, even though FSRS rates recall as high right after a review
      rSum += w * (lastCorrect.get(q.id)?.correct ? scheduler.retrievability(cards.get(q.id), now) : 0);
    }
    const enough = attempts >= MIN_ATTEMPTS && distinct >= MIN_DISTINCT;
    const mastery = enough && wSum > 0 ? rSum / wSum : null;
    const coverage = qs.length ? distinct / qs.length : 0;
    out.push({
      topicId,
      label: qs[0]?.topicPath.join(" › ") ?? topicId,
      mastery,
      coverage,
      attempts: Math.round(attempts),
      distinctSeen: distinct,
      total: qs.length,
      level: masteryLevel(mastery, coverage, distinct),
    });
  }
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

export function masteryLevel(mastery: number | null, coverage: number, distinct: number): TopicMastery["level"] {
  if (distinct === 0) return "Not started";
  if (mastery === null) return "Not enough data";
  if (mastery >= 0.9 && coverage >= 0.8) return "Mastered";
  if (mastery >= 0.8) return "Strong";
  if (mastery >= 0.5) return "Practising";
  return "Learning";
}

/** Difficulty-and-coverage-weighted overall mastery across topics with enough data. */
export function overallMastery(topics: TopicMastery[]): number | null {
  const known = topics.filter((t) => t.mastery !== null);
  if (!known.length) return null;
  const w = known.reduce((s, t) => s + t.total, 0);
  return known.reduce((s, t) => s + (t.mastery ?? 0) * t.total, 0) / w;
}

// ---------- session builder ----------

export interface SessionInput {
  questions: Question[]; // the active pool only
  cards: Map<string, Card>;
  events: AnswerEvent[];
  scheduler: Scheduler;
  now: Date;
  size: number;
  random?: () => number;
  /** Restrict to these topics ("focus" sessions). */
  topicIds?: string[];
  /** Questions to skip if possible (e.g. shown in the last few runs). */
  avoid?: ReadonlySet<string>;
  /** Game runs: randomise order within each priority group and favour fresh material. */
  game?: boolean;
}

export interface SessionPlan {
  items: Question[];
  due: number;
  weak: number;
  fresh: number;
  aheadOfSchedule: boolean;
}

/**
 * Builds an ordered session (LEARNING_SYSTEM §4): ~60% due reviews, ~25% weak topics, ~15% new,
 * every topic seen at least weekly, no topic over 40%, consecutive items from different topics.
 */
export function buildSession(input: SessionInput): SessionPlan {
  const { scheduler, now, size } = input;
  const random = input.random ?? Math.random;
  const topicPool = input.topicIds ? input.questions.filter((q) => input.topicIds!.includes(q.topicId)) : input.questions;
  // skip recently shown questions while enough others remain
  const unseenRecently = input.avoid ? topicPool.filter((q) => !input.avoid!.has(q.id)) : topicPool;
  const pool = unseenRecently.length >= Math.min(size, topicPool.length) ? unseenRecently : topicPool;
  if (!pool.length) return { items: [], due: 0, weak: 0, fresh: 0, aheadOfSchedule: false };

  const seen = new Set(input.events.map((e) => e.questionId));
  const lastSeenByTopic = new Map<string, number>();
  for (const e of input.events) {
    const q = pool.find((x) => x.id === e.questionId);
    if (q) lastSeenByTopic.set(q.topicId, Math.max(lastSeenByTopic.get(q.topicId) ?? 0, Date.parse(e.answeredAt)));
  }

  const dueList = pool
    .filter((q) => {
      const c = input.cards.get(q.id);
      return c && c.state !== State.New && new Date(c.due) <= now;
    })
    .sort((a, b) => scheduler.retrievability(input.cards.get(a.id), now) - scheduler.retrievability(input.cards.get(b.id), now));

  const mastery = topicMastery(pool, input.cards, input.events, scheduler, now);
  const weakTopics = mastery
    .filter((t) => t.mastery !== null && t.mastery < 0.8)
    .sort((a, b) => (a.mastery ?? 0) - (b.mastery ?? 0))
    .map((t) => t.topicId);
  const weakList = pool
    .filter((q) => weakTopics.includes(q.topicId) && seen.has(q.id))
    .sort((a, b) => weakTopics.indexOf(a.topicId) - weakTopics.indexOf(b.topicId) || scheduler.retrievability(input.cards.get(a.id), now) - scheduler.retrievability(input.cards.get(b.id), now));
  // new material in outline order (topic order of first appearance), shuffled within a topic
  const fresh = pool.filter((q) => !seen.has(q.id));
  const topicOrder = [...new Set(pool.map((q) => q.topicId))];
  const freshList = input.game ? shuffle(fresh, random) : shuffle(fresh, random).sort((a, b) => topicOrder.indexOf(a.topicId) - topicOrder.indexOf(b.topicId));
  if (input.game) {
    // games draw due and weak items in a random order (still only due/weak ones), never the same top few
    const d = shuffle(dueList, random);
    dueList.splice(0, dueList.length, ...d);
    const w = shuffle(weakList, random);
    weakList.splice(0, weakList.length, ...w);
  }

  const picked: Question[] = [];
  const has = new Set<string>();
  const counts = { due: 0, weak: 0, fresh: 0 };
  const topicCount = new Set(pool.map((q) => q.topicId)).size;
  const cap = Math.max(1, Math.ceil(size * 0.4), Math.ceil(size / topicCount));
  const perTopic = new Map<string, number>();
  const focus = !!input.topicIds && input.topicIds.length === 1;
  const take = (q: Question, slot: keyof typeof counts) => {
    if (has.has(q.id) || picked.length >= size) return false;
    if (!focus && (perTopic.get(q.topicId) ?? 0) >= cap) return false;
    has.add(q.id);
    picked.push(q);
    perTopic.set(q.topicId, (perTopic.get(q.topicId) ?? 0) + 1);
    counts[slot]++;
    return true;
  };

  // coverage: a topic not seen for 7 days gets one item first
  const weekAgo = now.getTime() - 7 * 86_400_000;
  for (const t of topicOrder) {
    const last = lastSeenByTopic.get(t);
    if (last !== undefined && last < weekAgo) {
      const q = dueList.find((x) => x.topicId === t) ?? pool.find((x) => x.topicId === t && seen.has(x.id));
      if (q) take(q, "due");
    }
  }
  const quota = (share: number) => Math.round(size * share);
  for (const q of dueList) if (counts.due < quota(input.game ? 0.35 : 0.6)) take(q, "due");
  for (const q of weakList) if (counts.weak < quota(input.game ? 0.15 : 0.25)) take(q, "weak");
  // round-robin new items across topics so new material is interleaved
  for (const q of interleaveByTopic(freshList)) if (picked.length < size && counts.fresh < Math.max(quota(0.15), size - picked.length)) take(q, "fresh");
  // fill any remaining slots: more due, weak, new, then lowest retrievability
  for (const list of [dueList, weakList, freshList]) for (const q of list) take(q, list === freshList ? "fresh" : list === dueList ? "due" : "weak");
  const aheadOfSchedule = dueList.length === 0 && freshList.length === 0;
  if (picked.length < size) {
    const rest = pool.filter((q) => !has.has(q.id)).sort((a, b) => scheduler.retrievability(input.cards.get(a.id), now) - scheduler.retrievability(input.cards.get(b.id), now));
    for (const q of rest) {
      if (picked.length >= size) break;
      has.add(q.id);
      picked.push(q);
    }
  }
  return { items: interleaveByTopic(picked), ...counts, aheadOfSchedule };
}

/** Reorders so consecutive items come from different topics where possible. */
export function interleaveByTopic<T extends { topicId: string }>(items: T[]): T[] {
  const buckets = new Map<string, T[]>();
  for (const it of items) {
    const b = buckets.get(it.topicId) ?? [];
    b.push(it);
    buckets.set(it.topicId, b);
  }
  const out: T[] = [];
  let last: string | null = null;
  while (out.length < items.length) {
    const candidates = [...buckets.entries()].filter(([, b]) => b.length).sort((a, b) => b[1].length - a[1].length);
    const pick = candidates.find(([t]) => t !== last) ?? candidates[0];
    if (!pick) break;
    out.push(pick[1].shift()!);
    last = pick[0];
  }
  return out;
}

function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

// ---------- question provider for the game ----------

/**
 * Serves a prepared session to the game. Gate requests get gate-friendly items; a question
 * answered wrong comes back once, 5–10 questions later.
 */
export class SessionProvider implements QuestionProvider {
  private queue: Question[];
  private served = 0;
  private retry: { q: Question; at: number }[] = [];
  private used = new Set<string>();
  constructor(
    items: Question[],
    private onAnswer: (q: Question, correct: boolean, input: AnswerInput, responseMs: number, shown: Choice[], encounter: QuestionRequest["encounter"]) => void,
    private random: () => number = Math.random,
    fallbackPool: Question[] = [],
    /** Share of the coin reward for a question (repeats of recent correct answers pay less). */
    private rewardFor: (q: Question) => number = () => 1,
  ) {
    this.queue = [...items];
    // the fallback is drawn in a random order too, so an exhausted session never replays a fixed list
    this.fallbackPool = shuffle(fallbackPool, random);
  }
  private fallbackPool: Question[];

  next(req: QuestionRequest): GameQuestion | null {
    const due = this.retry.findIndex((r) => r.at <= this.served);
    const candidates = due >= 0 ? [this.retry[due]!.q, ...this.queue] : this.queue;
    for (let i = 0; i < candidates.length; i++) {
      const q = candidates[i]!;
      const gq = toGameQuestion(q, {
        gate: req.gateOnly,
        quick: req.quick,
        random: this.random,
        onChecked: (correct, input, ms, shown) => {
          if (!correct && !this.retry.some((r) => r.q.id === q.id)) this.retry.push({ q, at: this.served + 5 + Math.floor(this.random() * 6) });
          this.onAnswer(q, correct, input, ms, shown, req.encounter);
        },
      });
      if (!gq) continue;
      gq.rewardScale = this.rewardFor(q);
      if (due >= 0 && i === 0) this.retry.splice(due, 1);
      else this.queue.splice(this.queue.indexOf(q), 1);
      this.served++;
      this.used.add(q.id);
      return gq;
    }
    // the session ran out: recycle from the fallback pool (lowest priority), then stop
    for (const q of this.fallbackPool) {
      if (this.used.has(q.id)) continue;
      const gq = toGameQuestion(q, { gate: req.gateOnly, quick: req.quick, random: this.random, onChecked: (c, inp, ms, shown) => this.onAnswer(q, c, inp, ms, shown, req.encounter) });
      if (gq) {
        gq.rewardScale = this.rewardFor(q);
        this.used.add(q.id);
        this.served++;
        return gq;
      }
    }
    return null;
  }
  get remaining() {
    return this.queue.length;
  }
}

// ---------- error notebook ----------

export interface NotebookEntry {
  question: Question;
  wrongAttempts: { at: string; given: AnswerInput }[];
  lastWrongAt: string;
}

/** Items answered wrong that have not since been answered right twice on different days. */
export function errorNotebook(questions: Question[], events: AnswerEvent[]): NotebookEntry[] {
  const byQ = new Map<string, AnswerEvent[]>();
  for (const e of [...events].sort((a, b) => a.answeredAt.localeCompare(b.answeredAt))) {
    const l = byQ.get(e.questionId) ?? [];
    l.push(e);
    byQ.set(e.questionId, l);
  }
  const out: NotebookEntry[] = [];
  for (const q of questions) {
    const evs = byQ.get(q.id);
    if (!evs) continue;
    const wrong = evs.filter((e) => !e.correct);
    if (!wrong.length) continue;
    const lastWrong = wrong[wrong.length - 1]!;
    const after = evs.filter((e) => e.answeredAt > lastWrong.answeredAt && e.correct);
    const days = new Set(after.map((e) => e.answeredAt.slice(0, 10)));
    if (days.size >= 2) continue; // cleared
    out.push({ question: q, wrongAttempts: wrong.map((e) => ({ at: e.answeredAt, given: e.given })), lastWrongAt: lastWrong.answeredAt });
  }
  return out.sort((a, b) => b.lastWrongAt.localeCompare(a.lastWrongAt));
}

// ---------- analytics ----------

export interface StudyStats {
  answered: number;
  correct: number;
  accuracy7d: number | null;
  accuracy30d: number | null;
  studyMinutes: number; // time on questions
  streakDays: number;
  dueToday: number;
  dueNext7: number;
  mastered: number; // questions with R ≥ 0.9 and ≥ 2 reps
}

export function studyStats(questions: Question[], cards: Map<string, Card>, events: AnswerEvent[], scheduler: Scheduler, now: Date, freezeDays = 1): StudyStats {
  const ms = (d: number) => now.getTime() - d * 86_400_000;
  const acc = (since: number) => {
    const evs = events.filter((e) => Date.parse(e.answeredAt) >= since);
    return evs.length ? evs.filter((e) => e.correct).length / evs.length : null;
  };
  const day = (d: Date) => d.toISOString().slice(0, 10);
  const days = new Set(events.map((e) => e.answeredAt.slice(0, 10)));
  // streak with slack: up to `freezeDays` missed days are forgiven per streak
  let streak = 0;
  let freezes = freezeDays;
  for (let i = 0; i < 3650; i++) {
    const d = day(new Date(ms(i)));
    if (days.has(d)) streak++;
    else if (i === 0) continue; // today not studied yet doesn't break it
    else if (freezes > 0) freezes--;
    else break;
  }
  const active = new Set(questions.map((q) => q.id));
  let dueToday = 0;
  let dueNext7 = 0;
  let mastered = 0;
  const endToday = new Date(now);
  endToday.setHours(23, 59, 59, 999);
  for (const [id, c] of cards) {
    if (!active.has(id) || c.state === State.New) continue;
    const due = new Date(c.due).getTime();
    if (due <= endToday.getTime()) dueToday++;
    else if (due <= now.getTime() + 7 * 86_400_000) dueNext7++;
    if (c.reps >= 2 && scheduler.retrievability(c, now) >= 0.9) mastered++;
  }
  return {
    answered: events.length,
    correct: events.filter((e) => e.correct).length,
    accuracy7d: acc(ms(7)),
    accuracy30d: acc(ms(30)),
    studyMinutes: Math.round(events.reduce((s, e) => s + Math.min(e.responseMs, 120_000), 0) / 60_000),
    streakDays: streak,
    dueToday,
    dueNext7,
    mastered,
  };
}

// ---------- study plan ----------

const MINUTES_PER_ITEM: Partial<Record<Question["type"], number>> = {
  mcq_single: 0.5,
  true_false: 0.25,
  identification: 0.75,
  fill_blank: 0.75,
  numeric: 2,
  ordering: 1.5,
  matching: 1.5,
};

export interface StudyPlan {
  daysLeft: number;
  newPerDay: number;
  reviewsPerDay: number;
  minutesNeeded: number;
  fits: boolean;
  warning: string | null;
  options: string[];
}

/** Realistic daily plan (LEARNING_SYSTEM §5). Never presents an impossible load as fine. */
export function makeStudyPlan(args: { questions: Question[]; seenIds: Set<string>; dueNext7: number; examDate: Date | null; dailyMinutes: number; daysPerWeek: number; now: Date }): StudyPlan {
  const { questions, seenIds, examDate, dailyMinutes, daysPerWeek, now } = args;
  const unseen = questions.filter((q) => !seenIds.has(q.id));
  const calendarDays = examDate ? Math.max(1, Math.ceil((examDate.getTime() - now.getTime()) / 86_400_000)) : 30;
  const studyDays = Math.max(1, Math.round((calendarDays * daysPerWeek) / 7));
  const newPerDay = Math.ceil(unseen.length / studyDays);
  const avgNew = unseen.length ? unseen.reduce((s, q) => s + (MINUTES_PER_ITEM[q.type] ?? 1), 0) / unseen.length : 0.5;
  const reviewsPerDay = Math.ceil(args.dueNext7 / 7 + newPerDay * 0.6); // new items come back for review
  const minutesNeeded = Math.ceil(newPerDay * avgNew + reviewsPerDay * 0.4);
  const fits = minutesNeeded <= dailyMinutes;
  const warning = fits
    ? null
    : `Covering all ${unseen.length} new questions${examDate ? " by your exam date" : " in 30 days"} needs about ${minutesNeeded} min a day; you set ${dailyMinutes}.`;
  return {
    daysLeft: calendarDays,
    newPerDay,
    reviewsPerDay,
    minutesNeeded,
    fits,
    warning,
    options: fits ? [] : [`Study ${minutesNeeded} min a day`, "Focus on weak and high-weight topics first", "Accept partial coverage and keep reviews up"],
  };
}
export { QuestionDeck, DeckProvider, secureRandom, type DeckStorage } from "./deck";
