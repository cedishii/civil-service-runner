import { describe, expect, it } from "vitest";
import { OpenAiCompatibleClient, parseJsonLoose } from "../src/openai-compatible";

const reply = (content: string, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status, headers });

describe("free-tier OpenAI-compatible client", () => {
  it("sends the key, asks for JSON, and parses generated questions", async () => {
    const calls: { url: string; body: any; auth: string }[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)), auth: (init.headers as Record<string, string>).authorization ?? "" });
      return reply('```json\n{"questions":[{"type":"mcq_single","prompt":"Q?","choices":["A","B","C"],"correct_index":"1","accepted":[],"numeric_value":null,"explanation":"e","quote":"q","difficulty":2,"requires_external_knowledge":false}]}\n```');
    }) as unknown as typeof fetch;
    const c = new OpenAiCompatibleClient({ baseUrl: "https://api.groq.com/openai/v1/", apiKey: "k1", model: "m", fetchImpl, sleep: async () => {} });
    const qs = await c.generate({ chapterTitle: "C", sectionTitle: "S", text: "source", maxQuestions: 3 });
    expect(calls[0]!.url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(calls[0]!.auth).toBe("Bearer k1");
    expect(calls[0]!.body.response_format).toEqual({ type: "json_object" });
    expect(qs[0]!.correct_index).toBe(1);
  });
  it("retries on 429 using Retry-After, then succeeds", async () => {
    let n = 0;
    const slept: number[] = [];
    const fetchImpl = (async () => (++n === 1 ? new Response("", { status: 429, headers: { "retry-after": "3" } }) : reply('{"answer":"Cell","ambiguous":false,"explanation_consistent":true}'))) as unknown as typeof fetch;
    const c = new OpenAiCompatibleClient({ baseUrl: "https://x", apiKey: "k", model: "m", fetchImpl, sleep: async (ms) => void slept.push(ms) });
    const r = await c.verify({ prompt: "p", sourceText: "s", explanation: "e" });
    expect(r.answer).toBe("Cell");
    expect(slept).toContain(3000);
  });
  it("explains a rejected key", async () => {
    const fetchImpl = (async () => new Response("", { status: 401 })) as unknown as typeof fetch;
    const c = new OpenAiCompatibleClient({ baseUrl: "https://x", apiKey: "bad", model: "m", fetchImpl, sleep: async () => {} });
    await expect(c.generate({ chapterTitle: "", sectionTitle: "", text: "", maxQuestions: 1 })).rejects.toThrow(/key was rejected/);
  });
  it("parses JSON wrapped in text", () => {
    expect(parseJsonLoose('Sure! {"a":1} hope that helps')).toEqual({ a: 1 });
    expect(() => parseJsonLoose("no json")).toThrow();
  });
});
