import { useState } from "react";
import { normalizeText } from "@app/questions";
import type { Nav } from "../App";
import { RichText } from "../components/RichText";
import { store, useStore } from "../lib/store";
import { aiClient } from "../lib/ai";

interface Passage {
  text: string;
  where: string;
  score: number;
}
interface Message {
  role: "user" | "assistant";
  text: string;
  passages?: Passage[];
  external?: string;
}

const STOP = new Set("the a an of to in and or is are was were be by for on with as at from that this what which who how why when does do it its explain me give another example simpler ano ang mga ng sa".split(" "));

/** Keyword retrieval (BM25-like) over the reviewer's document chunks and question explanations. */
export function retrieve(reviewerId: string, query: string, k = 4): Passage[] {
  const terms = normalizeText(query).split(" ").filter((t) => t.length > 2 && !STOP.has(t));
  if (!terms.length) return [];
  const docs: { text: string; where: string }[] = [];
  for (const d of store.state.documents.filter((x) => x.reviewerId === reviewerId)) for (const c of d.chunks ?? []) docs.push({ text: c.text, where: `${d.filename} · ${c.sectionTitle || c.chapterTitle} · p. ${c.pageStart}` });
  for (const q of store.questionsOf(reviewerId)) if (q.explanation) docs.push({ text: `${q.prompt}\n${q.explanation}`, where: `${q.originLabel ?? "Question"} · ${q.topicPath.join(" › ")}` });
  const N = docs.length || 1;
  const df = new Map<string, number>();
  const toks = docs.map((d) => normalizeText(d.text).split(" "));
  for (const t of terms) df.set(t, toks.filter((ws) => ws.some((w) => w.startsWith(t))).length);
  const avg = toks.reduce((s, w) => s + w.length, 0) / N;
  return docs
    .map((d, i) => {
      const ws = toks[i]!;
      let score = 0;
      for (const t of terms) {
        const tf = ws.filter((w) => w.startsWith(t)).length;
        if (!tf) continue;
        const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
        score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (ws.length / avg)));
      }
      return { ...d, score };
    })
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Source-first study assistant. Offline it shows the best passages; with an AI endpoint it writes an answer from them. */
export function Assistant({ reviewerId, nav }: { reviewerId: string; nav: Nav }) {
  const reviewer = useStore((s) => s.reviewers.find((r) => r.id === reviewerId));
  const settings = useStore((s) => s.settings);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  if (!reviewer) return null;

  const ask = async () => {
    const question = input.trim();
    if (!question || busy) return;
    setInput("");
    const passages = retrieve(reviewerId, question);
    const next: Message[] = [...messages, { role: "user", text: question }];
    setMessages(next);
    const ai = aiClient(settings);
    if (!ai) {
      setMessages([...next, { role: "assistant", text: passages.length ? "Here is what your materials say about that:" : "I couldn't find that in this reviewer's materials. Try other keywords, or import the chapter that covers it.", passages }]);
      return;
    }
    setBusy(true);
    try {
      const ps = passages.map((p) => ({ text: p.text.slice(0, 3000), where: p.where }));
      let r: { answer: string; external?: string };
      if (ai.answer) r = await ai.answer(question, ps);
      else {
        const res = await fetch(settings.aiEndpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task: "chat", question, passages: ps }) });
        if (!res.ok) throw new Error(`AI service returned ${res.status}`);
        r = (await res.json()) as { answer: string; external?: string };
      }
      setMessages([...next, { role: "assistant", text: r.answer, passages, external: r.external }]);
    } catch (e) {
      setMessages([...next, { role: "assistant", text: `The AI service is unavailable (${(e as Error).message}). Here are the most relevant passages from your materials:`, passages }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="screen">
      <button className="btn ghost small" onClick={() => nav({ name: "reviewer", id: reviewerId })}>← {reviewer.title}</button>
      <h1>Study assistant</h1>
      <p className="muted small">Answers come from this reviewer's materials, with page references. {aiClient(settings) ? "AI explanations are on; anything beyond your materials is labelled." : "Offline mode: shows the most relevant passages. Add a free AI key in Profile for written explanations."}</p>
      {messages.map((m, i) => (
        <div key={i} className={`card ${m.role === "user" ? "" : "light"}`} style={m.role === "user" ? { marginLeft: 40, background: "var(--ink-600)" } : undefined}>
          <RichText text={m.text} />
          {m.passages?.map((p, j) => (
            <div key={j} style={{ borderLeft: "3px solid var(--brass-500)", paddingLeft: 8, marginTop: 8 }}>
              <div className="small">{p.text.length > 500 ? p.text.slice(0, 497) + "…" : p.text}</div>
              <div className="small" style={{ color: "var(--ink-600)" }}>Source: {p.where}</div>
            </div>
          ))}
          {m.external && (
            <div style={{ marginTop: 8, padding: 8, background: "#efeafe", borderRadius: 8 }} className="small">
              <strong>Beyond your materials:</strong> <RichText text={m.external} />
            </div>
          )}
        </div>
      ))}
      <form className="row" style={{ position: "sticky", bottom: "calc(96px + var(--safe-bottom))" }} onSubmit={(e) => { e.preventDefault(); void ask(); }}>
        <input className="field grow" placeholder="Explain…, why is…, give an example of…" value={input} onChange={(e) => setInput(e.target.value)} />
        <button className="btn primary" disabled={busy || !input.trim()}>{busy ? "…" : "Ask"}</button>
      </form>
    </div>
  );
}
