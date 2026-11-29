// AI proxy for question generation, independent verification and the study assistant.
// Runs on Supabase Edge Functions (Deno). The Anthropic API key lives only here, in the
// ANTHROPIC_API_KEY secret, never on users' devices.
//
// Deploy:  supabase functions deploy generate --no-verify-jwt
// Secrets: supabase secrets set ANTHROPIC_API_KEY=... MONTHLY_BUDGET_USD=20 GENERATION_MODEL=claude-opus-5-5
import Anthropic from "npm:@anthropic-ai/sdk";
import { createClient } from "npm:@supabase/supabase-js@2";

const MODEL = Deno.env.get("GENERATION_MODEL") ?? "claude-opus-5-5";
const BUDGET_USD = Number(Deno.env.get("MONTHLY_BUDGET_USD") ?? "20");
// $ per million tokens (input, output). Update when the model or prices change.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

const client = new Anthropic(); // reads ANTHROPIC_API_KEY
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "content-type, authorization, apikey",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json" } });

const QUESTIONS_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "prompt", "explanation", "quote", "difficulty", "requires_external_knowledge", "choices", "correct_index", "accepted", "numeric_value"],
        properties: {
          type: { type: "string", enum: ["mcq_single", "true_false", "identification", "fill_blank", "numeric"] },
          prompt: { type: "string" },
          choices: { type: "array", items: { type: "string" } },
          correct_index: { type: "integer" },
          accepted: { type: "array", items: { type: "string" } },
          numeric_value: { type: ["number", "null"] },
          explanation: { type: "string" },
          quote: { type: "string" },
          difficulty: { type: "integer", enum: [1, 2, 3, 4, 5] },
          requires_external_knowledge: { type: "boolean" },
        },
      },
    },
  },
};

const VERIFY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "ambiguous", "explanation_consistent"],
  properties: { answer: { type: "string" }, ambiguous: { type: "boolean" }, explanation_consistent: { type: "boolean" } },
};

const CHAT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answer", "external"],
  properties: { answer: { type: "string" }, external: { type: "string" } },
};

const GENERATE_SYSTEM = `You write exam practice questions from a learner's own study material.
Rules:
- Use only facts stated in the SOURCE text. If a question needs outside knowledge, set requires_external_knowledge true.
- "quote" must be copied word for word from the SOURCE and must contain the information that proves the answer.
- Exactly one correct answer for single-answer types. Distractors are plausible (same category, common misconceptions, nearby concepts from the same text), similar in length and grammar. Never use "all of the above" or "none of the above", double negatives or trick wording.
- Choose the type that fits the content: definitions → identification or mcq_single; facts → mcq_single or true_false; formulas and quantities → numeric; key terms in context → fill_blank.
- Test understanding, not sentence matching. Do not copy long passages into the prompt.
- The explanation says why the answer is right and why the most tempting wrong option is wrong.
- Field rules: mcq_single uses choices (3–5) and correct_index; true_false uses choices ["True","False"] and correct_index; identification/fill_blank use accepted (all acceptable spellings) with empty choices and correct_index 0; numeric uses numeric_value. Unused fields: empty arrays, 0 or null.
- Write in the language of the SOURCE.`;

async function spent(): Promise<number> {
  const since = new Date();
  since.setUTCDate(1);
  since.setUTCHours(0, 0, 0, 0);
  const { data } = await db.from("ai_usage").select("cost_usd").gte("created_at", since.toISOString());
  return (data ?? []).reduce((s: number, r: { cost_usd: number }) => s + Number(r.cost_usd), 0);
}

async function ask<T>(task: string, system: string, user: string, schema: object, effort: "low" | "medium" | "high", maxTokens: number): Promise<T> {
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: maxTokens,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    system,
    messages: [{ role: "user", content: user }],
    output_config: { effort, format: { type: "json_schema", schema } },
  } as never);
  const r = response as unknown as { stop_reason: string; content: { type: string; text?: string }[]; usage: { input_tokens: number; output_tokens: number } };
  const [inPrice, outPrice] = PRICES[MODEL] ?? [4, 20];
  const cost = (r.usage.input_tokens * inPrice + r.usage.output_tokens * outPrice) / 1_000_000;
  await db.from("ai_usage").insert({ task, model: MODEL, input_tokens: r.usage.input_tokens, output_tokens: r.usage.output_tokens, cost_usd: cost });
  if (r.stop_reason === "refusal") throw new Error("The model declined this request.");
  if (r.stop_reason === "max_tokens") throw new Error("The response was cut off (max_tokens).");
  const text = r.content.filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
  return JSON.parse(text) as T;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid JSON" }, 400);
  }
  if ((await spent()) >= BUDGET_USD) return json({ error: "Monthly AI budget reached" }, 429);

  try {
    switch (body.task) {
      case "generate": {
        const text = String(body.text ?? "").slice(0, 40_000);
        const n = Math.max(1, Math.min(20, Number(body.maxQuestions ?? 5)));
        const user = `CHAPTER: ${body.chapterTitle}\nSECTION: ${body.sectionTitle}\nWrite up to ${n} questions.\n\nSOURCE:\n<<<\n${text}\n>>>`;
        return json(await ask("generate", GENERATE_SYSTEM, user, QUESTIONS_SCHEMA, "high", 16000));
      }
      case "verify": {
        const choices = Array.isArray(body.choices) ? (body.choices as string[]) : [];
        const user = `Answer this question using only the SOURCE. Do not guess a key; work it out yourself.
QUESTION: ${body.prompt}
${choices.length ? `CHOICES:\n${choices.map((c, i) => `${i + 1}. ${c}`).join("\n")}\nReturn the exact text of the choice you pick.` : "Return a short answer."}
Also report: ambiguous = true if more than one choice is defensibly correct; explanation_consistent = whether this EXPLANATION supports the answer you found: "${body.explanation}".

SOURCE:
<<<
${String(body.sourceText ?? "").slice(0, 20_000)}
>>>`;
        return json(await ask("verify", "You are a careful, independent exam answer checker.", user, VERIFY_SCHEMA, "high", 4000));
      }
      case "chat": {
        const passages = Array.isArray(body.passages) ? (body.passages as { text: string; where: string }[]).slice(0, 6) : [];
        const user = `QUESTION: ${body.question}

PASSAGES FROM THE LEARNER'S MATERIALS:
${passages.map((p, i) => `[${i + 1}] (${p.where})\n${String(p.text).slice(0, 3000)}`).join("\n\n")}

Answer from the passages and cite them like [1]. Put anything that goes beyond the passages in "external" (empty string if nothing).`;
        return json(await ask("chat", "You are a patient tutor. Explain clearly and simply, step by step for math. Prefer the learner's materials.", user, CHAT_SCHEMA, "medium", 6000));
      }
      default:
        return json({ error: "unknown task" }, 400);
    }
  } catch (e) {
    const status = e instanceof Anthropic.RateLimitError ? 429 : e instanceof Anthropic.APIError ? 502 : 500;
    return json({ error: (e as Error).message }, status);
  }
});
