// Shared contracts between the pillars. Keep this file dependency-free.

export type QuestionType =
  | "mcq_single"
  | "true_false"
  | "identification"
  | "fill_blank"
  | "numeric"
  | "matching"
  | "ordering"
  | "mcq_multi";

export type ValidationStatus = "validated" | "needs_review" | "low_confidence" | "failed_validation";
export type ApprovalStatus = "unreviewed" | "approved" | "rejected";
export type QuestionOrigin = "extracted" | "generated" | "user" | "bundled";
export type CognitiveLevel = "remember" | "understand" | "apply" | "analyze";

export interface Choice {
  id: string;
  text: string;
}

export interface NumericAnswer {
  value: number;
  tolerance?: number; // absolute tolerance
  unit?: string | null;
  decimals?: number;
}

export interface Answer {
  choiceIds?: string[];
  textAccepted?: string[];
  numeric?: NumericAnswer;
  latex?: string;
  pairs?: [string, string][];
  order?: string[];
}

export interface SourceRef {
  documentId?: string;
  chunkId?: string;
  page?: number;
  section?: string;
  quote?: string;
}

export interface Question {
  id: string;
  reviewerId: string;
  topicId: string;
  topicPath: string[]; // e.g. ["Numerical Ability", "Fractions"]
  type: QuestionType;
  difficulty: 1 | 2 | 3 | 4 | 5;
  cognitiveLevel?: CognitiveLevel;
  prompt: string; // Markdown with $inline$ / $$display$$ LaTeX
  choices?: Choice[];
  /** For matching: right-hand items */
  matchTargets?: Choice[];
  answer: Answer;
  explanation: string;
  solutionSteps?: string[];
  requiresExternalKnowledge?: boolean;
  /** Free-form labels, e.g. "level:professional", "lang:fil". */
  tags?: string[];
  origin: QuestionOrigin;
  /** Human-readable origin, e.g. "Mock Reviewer PH (MIT)". */
  originLabel?: string;
  sources: SourceRef[];
  validationStatus: ValidationStatus;
  validationNotes?: string[];
  confidence?: number;
  approvalStatus: ApprovalStatus;
  generation?: { provider: string; model: string; promptVersion: string; createdAt: string };
  version: number;
  createdAt: string;
  updatedAt: string;
}

/** What the player gave as an answer. */
export type AnswerInput =
  | { kind: "choice"; choiceIds: string[] }
  | { kind: "text"; text: string }
  | { kind: "numeric"; value: number; raw: string }
  | { kind: "pairs"; pairs: [string, string][] }
  | { kind: "order"; order: string[] }
  | { kind: "skip" }
  | { kind: "timeout" };

export interface AnswerFeedback {
  correct: boolean;
  correctAnswerText: string;
  explanation: string;
  sourceText?: string;
}

/** Encounter kinds the game can request. */
export type EncounterKind = "gate" | "checkpoint" | "door" | "gauntlet" | "guardian";

/** A render-ready question for the game. The game never sees answer keys directly. */
export interface GameQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  choices: Choice[]; // already shuffled; empty for typed answers
  topicLabel: string;
  /** Seconds of (slow-motion) time to answer. null = untimed, run pauses. */
  timeAllowanceSec: number | null;
  gateEligible: boolean;
  /** Share of the coin reward for a correct answer (repeats of recently answered questions pay less). */
  rewardScale?: number;
  check(answer: AnswerInput, responseMs: number): AnswerFeedback;
}

export interface QuestionRequest {
  encounter: EncounterKind;
  /** Gates need short questions with 2-3 choices. */
  gateOnly: boolean;
  /** Quick-fire gates (hard pace): very short prompts and choices, read at a glance. */
  quick?: boolean;
}

export interface QuestionProvider {
  next(request: QuestionRequest): GameQuestion | null;
}

export interface AnswerEvent {
  clientEventId: string;
  questionId: string;
  mode: StudyMode;
  encounter?: EncounterKind;
  runId?: string;
  correct: boolean;
  given: AnswerInput;
  responseMs: number;
  timeAllowanceMs: number | null;
  hintsUsed: number;
  choicesCount: number;
  answeredAt: string; // ISO
}

export type StudyMode = "runner" | "practice" | "error_notebook" | "flashcards" | "mock_exam" | "daily";

export interface RunResult {
  runId: string;
  seed: string;
  startedAt: string;
  durationMs: number;
  distanceM: number;
  quills: number;
  score: number;
  collisions: number;
  revived: boolean;
  guardiansDefeated: number;
  answers: AnswerEvent[];
}
