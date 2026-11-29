import type { Question, QuestionType } from "@app/contracts";

/** Shape the AI proxy returns for generated questions (validated before use). */
export interface LlmQuestion {
  type: QuestionType;
  prompt: string;
  choices?: string[];
  correct_index?: number;
  accepted?: string[];
  numeric_value?: number;
  explanation: string;
  quote: string; // verbatim sentence(s) from the source that support the answer
  difficulty?: 1 | 2 | 3 | 4 | 5;
  requires_external_knowledge?: boolean;
}

export interface VerifyResult {
  answer: string; // the verifier's own answer, given without seeing the key
  ambiguous: boolean;
  explanation_consistent: boolean;
}

/** Provider-neutral client. Implementations: HttpLlmClient (proxy) and test fakes. */
export interface LlmClient {
  readonly name: string;
  generate(input: { chapterTitle: string; sectionTitle: string; text: string; maxQuestions: number }): Promise<LlmQuestion[]>;
  verify(input: { prompt: string; choices?: string[]; sourceText: string; explanation: string }): Promise<VerifyResult>;
}

export const PROMPT_VERSION = "generate.v1";

/**
 * Calls the owner's AI proxy (supabase/functions/generate). The API key lives on the server only.
 * Only the text of the chunk being processed is sent.
 */
export class HttpLlmClient implements LlmClient {
  readonly name = "proxy";
  constructor(private endpoint: string, private fetchImpl: typeof fetch = fetch, private timeoutMs = 120_000) {}

  private async call<T>(body: unknown): Promise<T> {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      const res = await this.fetchImpl(this.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: ctrl.signal });
      if (!res.ok) throw new Error(`AI service returned ${res.status}${res.status === 429 ? " (rate or budget limit reached)" : ""}`);
      return (await res.json()) as T;
    } finally {
      clearTimeout(timer);
    }
  }

  async generate(input: { chapterTitle: string; sectionTitle: string; text: string; maxQuestions: number }): Promise<LlmQuestion[]> {
    const r = await this.call<{ questions?: unknown }>({ task: "generate", promptVersion: PROMPT_VERSION, ...input });
    return Array.isArray(r.questions) ? (r.questions as LlmQuestion[]) : [];
  }
  async verify(input: { prompt: string; choices?: string[]; sourceText: string; explanation: string }): Promise<VerifyResult> {
    return this.call<VerifyResult>({ task: "verify", promptVersion: PROMPT_VERSION, ...input });
  }
}

/** Converts a model response into our question shape. Returns null for malformed items. */
export function fromLlm(q: LlmQuestion, base: Pick<Question, "id" | "reviewerId" | "topicId" | "topicPath" | "sources">, provider: string, now: string): Question | null {
  if (!q || typeof q.prompt !== "string" || typeof q.type !== "string") return null;
  const common = {
    ...base,
    sources: base.sources.map((s) => ({ ...s, quote: q.quote })),
    difficulty: (q.difficulty ?? 3) as Question["difficulty"],
    prompt: q.prompt.trim(),
    explanation: (q.explanation ?? "").trim(),
    requiresExternalKnowledge: !!q.requires_external_knowledge,
    origin: "generated" as const,
    originLabel: "AI-generated from your document",
    generation: { provider, model: "proxy", promptVersion: PROMPT_VERSION, createdAt: now },
    validationStatus: "needs_review" as const,
    approvalStatus: "unreviewed" as const,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
  switch (q.type) {
    case "mcq_single":
    case "true_false": {
      const cs = q.type === "true_false" ? ["True", "False"] : (q.choices ?? []);
      if (cs.length < 2 || q.correct_index === undefined || !cs[q.correct_index]) return null;
      const choices = cs.map((t, i) => ({ id: String.fromCharCode(97 + i), text: String(t) }));
      return { ...common, type: q.type, choices, answer: { choiceIds: [choices[q.correct_index]!.id] } };
    }
    case "identification":
    case "fill_blank":
      if (!q.accepted?.length) return null;
      return { ...common, type: q.type, answer: { textAccepted: q.accepted.map(String) } };
    case "numeric":
      if (typeof q.numeric_value !== "number" || !Number.isFinite(q.numeric_value)) return null;
      return { ...common, type: "numeric", answer: { numeric: { value: q.numeric_value } } };
    default:
      return null;
  }
}
