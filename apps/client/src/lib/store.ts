import { openDB, type IDBPDatabase } from "idb";
import { useSyncExternalStore } from "react";
import type { AnswerEvent, AnswerInput, EncounterKind, Question, RunResult, StudyMode } from "@app/contracts";
import { makeScheduler, ratingFor, type FsrsCard, type Scheduler } from "@app/learning";
import type { Grade } from "ts-fsrs";
import { isActive } from "@app/questions";
import { audio } from "./audio";

export interface Reviewer {
  id: string;
  title: string;
  description: string;
  attribution?: string;
  bundled: boolean;
  useValidatedUnreviewed: boolean;
  examDate?: string;
  dailyMinutes?: number;
  createdAt: string;
}

export interface DocumentRecord {
  id: string;
  reviewerId: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  pageCount: number;
  status: "processing" | "completed" | "failed" | "needs_review";
  report?: ProcessingReport;
  blob?: Blob; // kept locally so "view source" works; never uploaded
  /** Text chunks with page references, for the study assistant's retrieval. */
  chunks?: { id: string; chapterTitle: string; sectionTitle: string; text: string; pageStart: number }[];
  createdAt: string;
}

export interface ProcessingReport {
  chapters: { title: string; status: "completed" | "failed" | "needs_review"; questions: number; error?: string }[];
  unreadablePages: number[];
  extractedQuestions: number;
  generatedQuestions: number;
  validated: number;
  needsReview: number;
  failed: number;
  duplicatesRemoved: number;
  method: string;
  notes: string[];
}

export interface Settings {
  quality: "low" | "medium" | "high";
  calmMode: boolean;
  showFps: boolean;
  onScreenButtons: boolean;
  textScale: number;
  reducedMotion: boolean;
  targetRetention: number;
  dailyGoal: number; // questions per day
  aiEndpoint: string; // optional proxy URL for AI generation (keys never on device)
  /** offline = built-in generator; free = your own free-tier key (stored only on this device); proxy = your server. */
  aiMode: "offline" | "free" | "proxy";
  freeProvider: "groq" | "openrouter" | "gemini" | "custom";
  freeApiKey: string;
  freeModel: string; // empty = provider default
  freeBaseUrl: string; // for "custom"
  aiDoubleCheck: boolean;
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  musicMuted: boolean;
  sfxMuted: boolean;
}

export interface Profile {
  xp: number;
  quills: number;
  lifetimeQuills: number;
  bestDistance: number;
  runs: number;
  gameMs: number;
  inventory: string[];
  equipped: { character: string; board: string; trail: string; environment: string };
  upgrades: { magnet: number; double: number };
  consumables: { boardRides: number; headStart: number; scoreBooster: number };
  achievements: Record<string, string>; // id -> unlocked ISO date
  /** id -> when its reward was claimed. Missing on older profiles, whose rewards were paid on unlock. */
  claimed?: Record<string, string>;
  lastReviewerId?: string;
  /** set once the 0.17 starter switch (Marco to Kate) has been applied; Marco can still be equipped */
  keptClassic?: boolean;
}

export interface RunRecord {
  runId: string;
  reviewerId: string | null;
  startedAt: string;
  durationMs: number;
  distanceM: number;
  quills: number;
  score: number;
  answered: number;
  correct: number;
}

export interface Report {
  id: string;
  questionId: string;
  reason: string;
  note: string;
  createdAt: string;
}

/** Picks a starting graphics preset from the device (users can change it in Profile). */
function detectQuality(): Settings["quality"] {
  if (typeof navigator === "undefined") return "medium";
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const cores = navigator.hardwareConcurrency ?? 4;
  if (mem <= 3 || cores <= 4) return "low";
  if (mem >= 8 && cores >= 8) return "high";
  return "medium";
}

const DEFAULT_SETTINGS: Settings = {
  quality: detectQuality(),
  calmMode: false,
  showFps: false,
  onScreenButtons: false,
  textScale: 1,
  reducedMotion: false,
  targetRetention: 0.9,
  dailyGoal: 20,
  aiEndpoint: "",
  aiMode: "offline",
  freeProvider: "groq",
  freeApiKey: "",
  freeModel: "",
  freeBaseUrl: "",
  aiDoubleCheck: true,
  masterVolume: 0.8,
  musicVolume: 0.75,
  sfxVolume: 0.8,
  musicMuted: false,
  sfxMuted: false,
};
const DEFAULT_PROFILE: Profile = {
  xp: 0,
  quills: 0,
  lifetimeQuills: 0,
  bestDistance: 0,
  runs: 0,
  gameMs: 0,
  inventory: ["char-kate", "char-courier", "board-paper", "trail-none", "env-archive"],
  equipped: { character: "char-kate", board: "board-paper", trail: "trail-none", environment: "env-archive" },
  upgrades: { magnet: 0, double: 0 },
  consumables: { boardRides: 3, headStart: 0, scoreBooster: 0 },
  achievements: {},
  claimed: {},
};

export interface State {
  ready: boolean;
  reviewers: Reviewer[];
  questions: Question[];
  events: AnswerEvent[];
  cards: Map<string, FsrsCard>;
  documents: DocumentRecord[];
  runs: RunRecord[];
  reports: Report[];
  settings: Settings;
  profile: Profile;
}

const CONTENT_VERSION = 1;

class Store {
  private db!: IDBPDatabase;
  state: State = {
    ready: false,
    reviewers: [],
    questions: [],
    events: [],
    cards: new Map(),
    documents: [],
    runs: [],
    reports: [],
    settings: DEFAULT_SETTINGS,
    profile: DEFAULT_PROFILE,
  };
  private listeners = new Set<() => void>();
  scheduler: Scheduler = makeScheduler();

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  };
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l();
  }

  async init(dbName = "study-runner") {
    this.db = await openDB(dbName, 1, {
      upgrade(db) {
        db.createObjectStore("reviewers", { keyPath: "id" });
        const q = db.createObjectStore("questions", { keyPath: "id" });
        q.createIndex("reviewerId", "reviewerId");
        db.createObjectStore("events", { keyPath: "clientEventId" });
        db.createObjectStore("cards", { keyPath: "questionId" });
        db.createObjectStore("documents", { keyPath: "id" });
        db.createObjectStore("runs", { keyPath: "runId" });
        db.createObjectStore("reports", { keyPath: "id" });
        db.createObjectStore("meta");
      },
    });
    await this.seedBundled();
    const [reviewers, questions, events, cardRows, documents, runs, reports, settings, profile] = await Promise.all([
      this.db.getAll("reviewers"),
      this.db.getAll("questions"),
      this.db.getAll("events"),
      this.db.getAll("cards"),
      this.db.getAll("documents"),
      this.db.getAll("runs"),
      this.db.getAll("reports"),
      this.db.get("meta", "settings"),
      this.db.get("meta", "profile"),
    ]);
    const s = { ...DEFAULT_SETTINGS, ...(settings ?? {}) };
    this.scheduler = makeScheduler({ targetRetention: s.targetRetention });
    this.set({
      ready: true,
      reviewers: (reviewers as Reviewer[]).sort((a, b) => Number(b.bundled) - Number(a.bundled) || a.createdAt.localeCompare(b.createdAt)),
      questions: questions as Question[],
      events: (events as AnswerEvent[]).sort((a, b) => a.answeredAt.localeCompare(b.answeredAt)),
      cards: new Map((cardRows as { questionId: string; card: FsrsCard }[]).map((r) => [r.questionId, reviveCard(r.card)])),
      documents: documents as DocumentRecord[],
      runs: runs as RunRecord[],
      reports: reports as Report[],
      settings: s,
      profile: migrateProfile(profile as Partial<Profile> | undefined),
    });
    applySettingsToDocument(s);
  }

  /** Adds bundled reviewers and any new bundled questions; never overwrites the user's edits. */
  private async seedBundled() {
    const version = await this.db.get("meta", "contentVersion");
    if (version === CONTENT_VERSION) return;
    // the bundled question data loads only when it needs seeding (keeps the app start small)
    const { bundledReviewers } = await import("@app/content");
    const tx = this.db.transaction(["reviewers", "questions"], "readwrite");
    for (const b of bundledReviewers()) {
      if (!(await tx.objectStore("reviewers").get(b.id))) {
        await tx.objectStore("reviewers").put({
          id: b.id,
          title: b.title,
          description: b.description,
          attribution: b.attribution,
          bundled: true,
          useValidatedUnreviewed: false,
          createdAt: "2026-11-29T00:00:00.000Z",
        } satisfies Reviewer);
      }
      for (const q of b.questions) if (!(await tx.objectStore("questions").get(q.id))) await tx.objectStore("questions").put(q);
    }
    await tx.done;
    await this.db.put("meta", CONTENT_VERSION, "contentVersion");
  }

  // ---------- queries ----------

  reviewer(id: string) {
    return this.state.reviewers.find((r) => r.id === id);
  }
  questionsOf(reviewerId: string | null) {
    return reviewerId ? this.state.questions.filter((q) => q.reviewerId === reviewerId) : this.state.questions;
  }
  activePool(reviewerId: string | null) {
    return this.questionsOf(reviewerId).filter((q) => isActive(q, this.reviewer(q.reviewerId)?.useValidatedUnreviewed ?? false));
  }
  eventsOf(reviewerId: string | null) {
    if (!reviewerId) return this.state.events;
    const ids = new Set(this.questionsOf(reviewerId).map((q) => q.id));
    return this.state.events.filter((e) => ids.has(e.questionId));
  }

  // ---------- answers ----------

  async recordAnswer(args: {
    question: Question;
    input: AnswerInput;
    correct: boolean;
    responseMs: number;
    mode: StudyMode;
    encounter?: EncounterKind;
    runId?: string;
    choicesCount: number;
    timeAllowanceMs: number | null;
    hintsUsed?: number;
    /** Self-rated flashcards set the FSRS grade directly. */
    ratingOverride?: Grade;
  }): Promise<AnswerEvent> {
    const now = new Date();
    const event: AnswerEvent = {
      clientEventId: `${now.getTime()}-${Math.random().toString(36).slice(2, 8)}`,
      questionId: args.question.id,
      mode: args.mode,
      encounter: args.encounter,
      runId: args.runId,
      correct: args.correct,
      given: args.input,
      responseMs: args.responseMs,
      timeAllowanceMs: args.timeAllowanceMs,
      hintsUsed: args.hintsUsed ?? 0,
      choicesCount: args.choicesCount,
      answeredAt: now.toISOString(),
    };
    const card = this.scheduler.review(this.state.cards.get(args.question.id) ?? null, args.ratingOverride ?? ratingFor(event), now);
    const cards = new Map(this.state.cards);
    cards.set(args.question.id, card);
    const profile = { ...this.state.profile, xp: this.state.profile.xp + (args.correct ? 10 : 2) };
    this.set({ events: [...this.state.events, event], cards, profile });
    await Promise.all([
      this.db.put("events", event),
      this.db.put("cards", { questionId: args.question.id, card }),
      this.db.put("meta", profile, "profile"),
    ]);
    return event;
  }

  async finishRun(result: RunResult, reviewerId: string | null, walletSpent: number, used: { boardRides: number; headStart: boolean; scoreBooster: boolean } = { boardRides: 0, headStart: false, scoreBooster: false }) {
    const answered = this.state.events.filter((e) => e.runId === result.runId);
    const rec: RunRecord = {
      runId: result.runId,
      reviewerId,
      startedAt: result.startedAt,
      durationMs: result.durationMs,
      distanceM: result.distanceM,
      quills: result.quills,
      score: result.score,
      answered: answered.length,
      correct: answered.filter((e) => e.correct).length,
    };
    const p = this.state.profile;
    const profile: Profile = {
      ...p,
      quills: Math.max(0, p.quills + result.quills - walletSpent),
      lifetimeQuills: p.lifetimeQuills + result.quills,
      bestDistance: Math.max(p.bestDistance, result.distanceM),
      runs: p.runs + 1,
      gameMs: p.gameMs + result.durationMs,
      xp: p.xp + Math.floor(result.distanceM / 100),
      lastReviewerId: reviewerId ?? p.lastReviewerId,
      consumables: {
        boardRides: Math.max(0, p.consumables.boardRides - used.boardRides),
        headStart: Math.max(0, p.consumables.headStart - (used.headStart ? 1 : 0)),
        scoreBooster: Math.max(0, p.consumables.scoreBooster - (used.scoreBooster ? 1 : 0)),
      },
    };
    this.set({ runs: [...this.state.runs, rec], profile });
    await Promise.all([this.db.put("runs", rec), this.db.put("meta", profile, "profile")]);
    return rec;
  }

  async updateProfile(patch: Partial<Profile>) {
    const profile = { ...this.state.profile, ...patch };
    this.set({ profile });
    await this.db.put("meta", profile, "profile");
  }

  async updateSettings(patch: Partial<Settings>) {
    const settings = { ...this.state.settings, ...patch };
    if (patch.targetRetention) this.scheduler = makeScheduler({ targetRetention: settings.targetRetention });
    this.set({ settings });
    applySettingsToDocument(settings);
    await this.db.put("meta", settings, "settings");
  }

  // ---------- reviewers and questions ----------

  async saveReviewer(r: Reviewer) {
    const reviewers = this.state.reviewers.some((x) => x.id === r.id) ? this.state.reviewers.map((x) => (x.id === r.id ? r : x)) : [...this.state.reviewers, r];
    this.set({ reviewers });
    await this.db.put("reviewers", r);
  }

  async deleteReviewer(id: string) {
    const qIds = new Set(this.questionsOf(id).map((q) => q.id));
    const docs = this.state.documents.filter((d) => d.reviewerId === id);
    const tx = this.db.transaction(["reviewers", "questions", "cards", "documents", "events"], "readwrite");
    await tx.objectStore("reviewers").delete(id);
    for (const qid of qIds) {
      await tx.objectStore("questions").delete(qid);
      await tx.objectStore("cards").delete(qid);
    }
    for (const d of docs) await tx.objectStore("documents").delete(d.id);
    for (const e of this.state.events) if (qIds.has(e.questionId)) await tx.objectStore("events").delete(e.clientEventId);
    await tx.done;
    const cards = new Map(this.state.cards);
    for (const qid of qIds) cards.delete(qid);
    this.set({
      reviewers: this.state.reviewers.filter((r) => r.id !== id),
      questions: this.state.questions.filter((q) => !qIds.has(q.id)),
      events: this.state.events.filter((e) => !qIds.has(e.questionId)),
      documents: this.state.documents.filter((d) => d.reviewerId !== id),
      cards,
    });
  }

  async saveQuestions(qs: Question[]) {
    const byId = new Map(this.state.questions.map((q) => [q.id, q]));
    const tx = this.db.transaction("questions", "readwrite");
    for (const q of qs) {
      byId.set(q.id, q);
      await tx.store.put(q);
    }
    await tx.done;
    this.set({ questions: [...byId.values()] });
  }

  async deleteQuestions(ids: string[]) {
    const set = new Set(ids);
    const tx = this.db.transaction(["questions", "cards"], "readwrite");
    for (const id of ids) {
      await tx.objectStore("questions").delete(id);
      await tx.objectStore("cards").delete(id);
    }
    await tx.done;
    const cards = new Map(this.state.cards);
    for (const id of ids) cards.delete(id);
    this.set({ questions: this.state.questions.filter((q) => !set.has(q.id)), cards });
  }

  async report(questionId: string, reason: string, note: string) {
    const r: Report = { id: `${Date.now()}`, questionId, reason, note, createdAt: new Date().toISOString() };
    const q = this.state.questions.find((x) => x.id === questionId);
    // a report pulls the question from study pools until the user reviews it
    if (q) await this.saveQuestions([{ ...q, validationStatus: "needs_review", approvalStatus: "unreviewed", validationNotes: [...(q.validationNotes ?? []), `Reported: ${reason}${note ? ` (${note})` : ""}`], updatedAt: r.createdAt }]);
    this.set({ reports: [...this.state.reports, r] });
    await this.db.put("reports", r);
  }

  async saveDocument(d: DocumentRecord) {
    const documents = this.state.documents.some((x) => x.id === d.id) ? this.state.documents.map((x) => (x.id === d.id ? d : x)) : [...this.state.documents, d];
    this.set({ documents });
    await this.db.put("documents", d);
  }

  async deleteDocument(id: string) {
    const qs = this.state.questions.filter((q) => q.sources.length > 0 && q.sources.every((s) => s.documentId === id));
    await this.deleteQuestions(qs.map((q) => q.id));
    await this.db.delete("documents", id);
    this.set({ documents: this.state.documents.filter((d) => d.id !== id) });
  }

  /** Deletes every local record (Profile → Delete all my data). Bundled content is re-seeded. */
  async deleteAll() {
    this.db.close();
    await new Promise<void>((res, rej) => {
      const req = indexedDB.deleteDatabase("study-runner");
      req.onsuccess = () => res();
      req.onerror = () => rej(req.error);
      req.onblocked = () => res();
    });
    await this.init();
  }

  async exportData(): Promise<string> {
    const { reviewers, questions, events, documents, runs, settings, profile } = this.state;
    const cards = [...this.state.cards.entries()];
    return JSON.stringify({ format: "study-runner-export", version: 1, exportedAt: new Date().toISOString(), reviewers, questions: questions.filter((q) => q.origin !== "bundled"), events, cards, documents: documents.map(({ blob: _b, ...d }) => d), runs, settings: { ...settings, freeApiKey: settings.freeApiKey ? "(removed)" : "" }, profile }, null, 1);
  }
}

function migrateProfile(p: Partial<Profile> | undefined): Profile {
  const merged = { ...DEFAULT_PROFILE, ...(p ?? {}) };
  return {
    ...merged,
    // everyone owns the free runners (Kate joined in 0.17 as the new starter)
    inventory: [...new Set([...merged.inventory, "board-paper", "char-kate", "char-courier"])],
    equipped: { ...DEFAULT_PROFILE.equipped, ...(p?.equipped ?? {}), ...(p?.equipped?.character === "char-courier" && !p?.keptClassic ? { character: "char-kate" } : {}) },
    keptClassic: true,
    upgrades: { ...DEFAULT_PROFILE.upgrades, ...(p?.upgrades ?? {}) },
    consumables: { ...DEFAULT_PROFILE.consumables, ...(p?.consumables ?? {}) },
  };
}

function reviveCard(c: FsrsCard): FsrsCard {
  return { ...c, due: new Date(c.due), last_review: c.last_review ? new Date(c.last_review) : undefined };
}

function applySettingsToDocument(s: Settings) {
  audio.configure(s);
  if (typeof document === "undefined") return;
  document.documentElement.style.setProperty("--scale", String(s.textScale));
  document.documentElement.classList.toggle("reduced-motion", s.reducedMotion);
}

export const store = new Store();

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(store.subscribe, () => select(store.state));
}
