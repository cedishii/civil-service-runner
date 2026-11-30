import type { AnswerInput, Choice, GameQuestion, Question, QuestionProvider, QuestionRequest } from "@app/contracts";
import { toGameQuestion } from "@app/questions";

/**
 * Question selection for the games: a persistent shuffled deck.
 *
 * Why a deck: every earlier approach rebuilt a ranked list at the start of each run from mostly the
 * same inputs (due cards first, then a fixed fill order, then a topic interleave that always took
 * the biggest topic next), so runs looked alike and the same few questions kept coming back.
 *
 * How it works:
 * - all eligible questions are shuffled into a deck that lives in storage, so it carries over between
 *   runs, game modes and app restarts; each question is served once per pass through the deck;
 * - each draw picks at random (weighted) among the next few cards that fit the encounter, so the
 *   order is never a fixed list, weak or due questions get a mild boost, and the same topic rarely
 *   comes twice in a row;
 * - when the deck runs out it is reshuffled, with the most recently served questions kept out of
 *   the first part of the new pass, so a pass boundary never replays what you just saw;
 * - questions added to the set are slotted in at random places; removed ones are dropped.
 */

export interface DeckStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
}

interface DeckState {
  v: 1;
  pass: number;
  /** still to come in this pass, in shuffled order */
  order: string[];
  /** already served in this pass */
  served: string[];
  /** the last questions served, newest last (kept across passes) */
  recent: string[];
}

/** a strong default random source (crypto when available), never seeded the same way twice */
export function secureRandom(): number {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.getRandomValues) {
    const a = new Uint32Array(1);
    c.getRandomValues(a);
    return a[0]! / 4294967296;
  }
  return Math.random();
}

function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

const WINDOW = 6;

export class QuestionDeck {
  private state: DeckState;
  constructor(
    private storage: DeckStorage,
    private key: string,
    private random: () => number = secureRandom,
  ) {
    let s: DeckState | null = null;
    try {
      const raw = storage.get(key);
      const parsed = raw ? (JSON.parse(raw) as DeckState) : null;
      if (parsed && parsed.v === 1 && Array.isArray(parsed.order) && Array.isArray(parsed.served)) s = parsed;
    } catch {
      s = null;
    }
    this.state = s ?? { v: 1, pass: 0, order: [], served: [], recent: [] };
  }

  get pass() {
    return this.state.pass;
  }
  get remaining() {
    return this.state.order.length;
  }

  /** Brings the deck in line with the current question set (new ones slotted in at random). */
  sync(ids: string[]) {
    const all = new Set(ids);
    const s = this.state;
    s.order = s.order.filter((id) => all.has(id));
    s.served = s.served.filter((id) => all.has(id));
    s.recent = s.recent.filter((id) => all.has(id));
    const known = new Set([...s.order, ...s.served]);
    const fresh = shuffle(ids.filter((id) => !known.has(id)), this.random);
    for (const id of fresh) s.order.splice(Math.floor(this.random() * (s.order.length + 1)), 0, id);
    this.save();
  }

  /**
   * Draws the next question that `accept` allows. `weight` (default 1) biases the pick among the
   * next few acceptable cards; `topicOf` lets it avoid repeating the previous topic.
   */
  draw(accept: (id: string) => boolean, weight: (id: string) => number = () => 1, topicOf?: (id: string) => string): string | null {
    for (let attempt = 0; attempt < 2; attempt++) {
      const s = this.state;
      const window: number[] = [];
      for (let i = 0; i < s.order.length && window.length < WINDOW; i++) if (accept(s.order[i]!)) window.push(i);
      if (window.length) {
        const lastTopic = topicOf && s.recent.length ? topicOf(s.recent[s.recent.length - 1]!) : null;
        const w = window.map((i) => Math.max(0.01, weight(s.order[i]!)) * (lastTopic !== null && topicOf!(s.order[i]!) === lastTopic ? 0.3 : 1));
        let r = this.random() * w.reduce((a, b) => a + b, 0);
        let k = 0;
        while (k < w.length - 1 && (r -= w[k]!) > 0) k++;
        const id = s.order.splice(window[k]!, 1)[0]!;
        s.served.push(id);
        s.recent.push(id);
        if (s.recent.length > 60) s.recent.splice(0, s.recent.length - 60);
        this.save();
        return id;
      }
      // nothing acceptable left in this pass: start a new one
      if (!this.reshuffle()) return null;
    }
    return null;
  }

  /** Starts a new pass: everything reshuffled, the most recent ones kept out of the opening stretch. */
  private reshuffle(): boolean {
    const s = this.state;
    const all = [...s.order, ...s.served];
    if (!all.length) return false;
    const hold = new Set(s.recent.slice(-Math.min(30, Math.floor(all.length / 3))));
    const rest = shuffle(all.filter((id) => !hold.has(id)), this.random);
    const held = shuffle(all.filter((id) => hold.has(id)), this.random);
    // the held-back ones go into the second half of the new pass, at random places
    const order = [...rest];
    const half = Math.min(order.length, Math.floor(all.length / 2));
    for (const id of held) order.splice(half + Math.floor(this.random() * (order.length - half + 1)), 0, id);
    s.order = order;
    s.served = [];
    s.pass++;
    this.save();
    return true;
  }

  private save() {
    try {
      this.storage.set(this.key, JSON.stringify(this.state));
    } catch {
      /* storage full or blocked: the deck still works for this session */
    }
  }
}

/**
 * Serves questions to a run from the deck. A question answered wrong comes back once, 5–10
 * questions later in the same run (that's learning, not a predictable rotation).
 */
export class DeckProvider implements QuestionProvider {
  private served = 0;
  private retry: { q: Question; at: number }[] = [];
  private byId: Map<string, Question>;
  constructor(
    private deck: QuestionDeck,
    questions: Question[],
    private onAnswer: (q: Question, correct: boolean, input: AnswerInput, responseMs: number, shown: Choice[], encounter: QuestionRequest["encounter"]) => void,
    private opts: { random?: () => number; rewardFor?: (q: Question) => number; weightFor?: (q: Question) => number } = {},
  ) {
    this.byId = new Map(questions.map((q) => [q.id, q]));
    deck.sync(questions.map((q) => q.id));
  }

  next(req: QuestionRequest): GameQuestion | null {
    const random = this.opts.random ?? secureRandom;
    const make = (q: Question) =>
      toGameQuestion(q, {
        gate: req.gateOnly,
        quick: req.quick,
        random,
        onChecked: (correct, input, ms, shown) => {
          if (!correct && !this.retry.some((r) => r.q.id === q.id)) this.retry.push({ q, at: this.served + 5 + Math.floor(random() * 6) });
          this.onAnswer(q, correct, input, ms, shown, req.encounter);
        },
      });
    const finish = (q: Question, gq: GameQuestion) => {
      gq.rewardScale = this.opts.rewardFor?.(q) ?? 1;
      this.served++;
      return gq;
    };
    const due = this.retry.findIndex((r) => r.at <= this.served);
    if (due >= 0) {
      const { q } = this.retry[due]!;
      const gq = make(q);
      if (gq) {
        this.retry.splice(due, 1);
        return finish(q, gq);
      }
    }
    const built = new Map<string, GameQuestion>();
    const id = this.deck.draw(
      (qid) => {
        const q = this.byId.get(qid);
        if (!q) return false;
        const gq = make(q);
        if (gq) built.set(qid, gq);
        return !!gq;
      },
      (qid) => {
        const q = this.byId.get(qid);
        return q ? (this.opts.weightFor?.(q) ?? 1) : 1;
      },
      (qid) => this.byId.get(qid)?.topicId ?? "",
    );
    if (!id) return null;
    const q = this.byId.get(id)!;
    return finish(q, built.get(id) ?? make(q)!);
  }
}
