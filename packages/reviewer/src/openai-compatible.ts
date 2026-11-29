import type { LlmClient, LlmQuestion, VerifyResult } from "./llm";

/**
 * Direct client for OpenAI-compatible chat APIs with free tiers (Groq, OpenRouter, Gemini's
 * OpenAI endpoint). "Bring your own key": the key is the user's own and stays on their device.
 */
export interface OpenAiCompatibleConfig {
  baseUrl: string; // e.g. https://api.groq.com/openai/v1
  apiKey: string;
  model: string;
  /** Minimum gap between requests, to stay under free-tier requests-per-minute limits. */
  minIntervalMs?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

export const FREE_PROVIDERS = {
  groq: {
    label: "Groq (free tier, no training on your data)",
    baseUrl: "https://api.groq.com/openai/v1",
    model: "openai/gpt-oss-120b",
    keyUrl: "https://console.groq.com/keys",
    minIntervalMs: 2200, // ~27 requests/minute, under the 30 RPM free limit
  },
  openrouter: {
    label: "OpenRouter (free models, 50 requests/day)",
    baseUrl: "https://openrouter.ai/api/v1",
    model: "openai/gpt-oss-120b:free",
    keyUrl: "https://openrouter.ai/keys",
    minIntervalMs: 3200, // 20 RPM on :free models
  },
  gemini: {
    label: "Google Gemini (free tier; may be used for training)",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-2.5-flash",
    keyUrl: "https://aistudio.google.com/apikey",
    minIntervalMs: 6500, // free tiers allow only a few requests per minute
  },
} as const;
export type FreeProviderId = keyof typeof FREE_PROVIDERS;

const GENERATE_SYSTEM = `You write exam practice questions from a learner's own study material.
Return ONLY a JSON object: {"questions":[...]} where each item has:
type ("mcq_single" | "true_false" | "identification" | "fill_blank" | "numeric"), prompt, choices (array of strings),
correct_index (integer), accepted (array of strings), numeric_value (number or null), explanation, quote, difficulty (1-5),
requires_external_knowledge (boolean).
Rules:
- Use only facts stated in the SOURCE. If outside knowledge is needed, set requires_external_knowledge true.
- "quote" is copied word for word from the SOURCE and contains the information that proves the answer.
- Exactly one correct answer. Distractors are plausible, from the same category, similar in length. Never "all of the above"/"none of the above", no double negatives or tricks.
- mcq_single: 3-5 choices + correct_index. true_false: choices ["True","False"] + correct_index. identification/fill_blank: accepted spellings, choices []. numeric: numeric_value.
- The explanation says why the answer is right and why the most tempting wrong option is wrong.
- Write in the language of the SOURCE.`;

export class OpenAiCompatibleClient implements LlmClient {
  readonly name: string;
  private last = 0;
  private fetchImpl: typeof fetch;
  private sleep: (ms: number) => Promise<void>;
  constructor(private cfg: OpenAiCompatibleConfig) {
    this.name = `byok:${cfg.model}`;
    this.fetchImpl = cfg.fetchImpl ?? fetch.bind(globalThis);
    this.sleep = cfg.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  }

  private async chat(system: string, user: string, maxTokens: number): Promise<unknown> {
    for (let attempt = 0; attempt < 4; attempt++) {
      const wait = this.last + (this.cfg.minIntervalMs ?? 0) - Date.now();
      if (wait > 0) await this.sleep(wait);
      this.last = Date.now();
      const res = await this.fetchImpl(`${this.cfg.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.cfg.apiKey}` },
        body: JSON.stringify({
          model: this.cfg.model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
          response_format: { type: "json_object" },
          max_tokens: maxTokens,
          temperature: 0.3,
        }),
      });
      if (res.status === 429 || res.status >= 500) {
        // free tiers rate-limit often: honour Retry-After, else back off
        const after = Number(res.headers.get("retry-after"));
        await this.sleep(Number.isFinite(after) && after > 0 ? Math.min(after, 60) * 1000 : 2000 * 2 ** attempt);
        if (attempt === 3) throw new Error(res.status === 429 ? "the free daily or per-minute limit was reached; try again later" : `the AI service returned ${res.status}`);
        continue;
      }
      if (res.status === 401 || res.status === 403) throw new Error("the API key was rejected; check it in Profile");
      if (!res.ok) throw new Error(`the AI service returned ${res.status}`);
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      return parseJsonLoose(data.choices?.[0]?.message?.content ?? "");
    }
    throw new Error("the AI service did not respond");
  }

  async generate(input: { chapterTitle: string; sectionTitle: string; text: string; maxQuestions: number }): Promise<LlmQuestion[]> {
    const user = `CHAPTER: ${input.chapterTitle}\nSECTION: ${input.sectionTitle}\nWrite up to ${Math.min(10, input.maxQuestions)} questions.\n\nSOURCE:\n<<<\n${input.text.slice(0, 12_000)}\n>>>`;
    const out = (await this.chat(GENERATE_SYSTEM, user, 4000)) as { questions?: unknown };
    return Array.isArray(out?.questions) ? (out.questions as LlmQuestion[]).map(normalise) : [];
  }

  async verify(input: { prompt: string; choices?: string[]; sourceText: string; explanation: string }): Promise<VerifyResult> {
    const user = `Answer using only the SOURCE; work it out yourself.
QUESTION: ${input.prompt}
${input.choices?.length ? `CHOICES:\n${input.choices.map((c, i) => `${i + 1}. ${c}`).join("\n")}\nGive the exact text of the choice you pick.` : "Give a short answer."}
Return ONLY JSON: {"answer": string, "ambiguous": boolean (more than one choice defensible), "explanation_consistent": boolean (does this explanation support your answer: "${input.explanation.replace(/"/g, "'")}")}

SOURCE:
<<<
${input.sourceText.slice(0, 8000)}
>>>`;
    const r = (await this.chat("You are a careful, independent exam answer checker.", user, 600)) as Partial<VerifyResult>;
    return { answer: String(r?.answer ?? ""), ambiguous: !!r?.ambiguous, explanation_consistent: r?.explanation_consistent !== false };
  }

  /** Study assistant answer from retrieved passages. */
  async answer(question: string, passages: { text: string; where: string }[]): Promise<{ answer: string; external: string }> {
    const user = `QUESTION: ${question}

PASSAGES FROM THE LEARNER'S MATERIALS:
${passages.map((p, i) => `[${i + 1}] (${p.where})\n${p.text.slice(0, 2500)}`).join("\n\n")}

Return ONLY JSON: {"answer": string citing passages like [1], "external": string with anything beyond the passages, or ""}`;
    const r = (await this.chat("You are a patient tutor. Explain clearly and simply; step by step for math. Prefer the learner's materials.", user, 1500)) as { answer?: string; external?: string };
    return { answer: String(r?.answer ?? ""), external: String(r?.external ?? "") };
  }
}

/** Accepts plain JSON, JSON in a ```json fence, or JSON surrounded by text. */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(t.slice(start, end + 1));
      } catch {
        /* fall through */
      }
    }
    throw new Error("the AI reply was not valid JSON");
  }
}

function normalise(q: LlmQuestion): LlmQuestion {
  // small models sometimes send numbers as strings or a 1-based index
  const out = { ...q };
  if (typeof out.correct_index === "string") out.correct_index = Number(out.correct_index);
  if (typeof out.numeric_value === "string") out.numeric_value = Number(out.numeric_value);
  if (out.type === "true_false") out.choices = ["True", "False"];
  return out;
}
