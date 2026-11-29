import { Suspense, lazy, useEffect, useState } from "react";
import type { Question, QuestionType } from "@app/contracts";
import { validateStructure } from "@app/questions";
import { RichText } from "../components/RichText";
const SourceViewer = lazy(() => import("../components/SourceViewer").then((m) => ({ default: m.SourceViewer })));
import { store, useStore } from "../lib/store";

const TYPES: QuestionType[] = ["mcq_single", "true_false", "identification", "fill_blank", "numeric", "ordering"];

/** Edit any field, approve/reject, view the source page, delete. Every save re-runs validation. */
export function QuestionEditor({ id, onBack }: { id: string; onBack: () => void }) {
  const original = useStore((s) => s.questions.find((q) => q.id === id));
  const [q, setQ] = useState<Question | null>(original ?? null);
  const [showSource, setShowSource] = useState(false);
  useEffect(() => setQ(original ?? null), [original?.id]);
  if (!q || !original) return <div className="screen"><button className="btn ghost small" onClick={onBack}>← Back</button><p>Question not found.</p></div>;

  const report = validateStructure(q);
  const save = async (patch: Partial<Question> = {}) => {
    const next = { ...q, ...patch };
    const r = validateStructure(next);
    // a human edit replaces earlier automatic notes; keep report notes
    const final: Question = {
      ...next,
      validationStatus: r.status === "validated" ? "validated" : r.status,
      validationNotes: [...r.errors, ...r.warnings, ...(original.validationNotes ?? []).filter((n) => n.startsWith("Reported"))],
      version: q.version + 1,
      updatedAt: new Date().toISOString(),
    };
    await store.saveQuestions([final]);
    setQ(final);
  };
  const set = (patch: Partial<Question>) => setQ({ ...q, ...patch });
  const choices = q.choices ?? [];

  const changeType = (type: QuestionType) => {
    if (type === "true_false") set({ type, choices: [{ id: "t", text: "True" }, { id: "f", text: "False" }], answer: { choiceIds: ["t"] } });
    else if (type === "numeric") set({ type, choices: undefined, answer: { numeric: { value: 0 } } });
    else if (type === "identification" || type === "fill_blank") set({ type, choices: undefined, answer: { textAccepted: [""] } });
    else if (type === "ordering") {
      const cs = choices.length ? choices : [{ id: "a", text: "First" }, { id: "b", text: "Second" }];
      set({ type, choices: cs, answer: { order: cs.map((c) => c.id) } });
    } else {
      const cs = choices.length >= 2 ? choices : [{ id: "a", text: "Option A" }, { id: "b", text: "Option B" }, { id: "c", text: "Option C" }];
      set({ type, choices: cs, answer: { choiceIds: [cs[0]!.id] } });
    }
  };

  return (
    <div className="screen">
      <button className="btn ghost small" onClick={onBack}>← Back</button>
      <h1>Edit question</h1>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className={`chip ${q.validationStatus === "validated" ? "ok" : q.validationStatus === "failed_validation" ? "bad" : "warn"}`}>{q.validationStatus.replace("_", " ")}</span>
        <span className={`chip ${q.approvalStatus === "approved" ? "ok" : q.approvalStatus === "rejected" ? "bad" : "info"}`}>{q.approvalStatus}</span>
        {q.originLabel && <span className="chip">{q.originLabel}</span>}
        {q.generation && <span className="chip">{q.generation.provider} · {q.generation.promptVersion}</span>}
      </div>
      {(report.errors.length > 0 || report.warnings.length > 0 || (q.validationNotes ?? []).length > 0) && (
        <div className="card small">
          {report.errors.map((e) => <div key={e} style={{ color: "var(--coral-500)" }}>✗ {e}</div>)}
          {report.warnings.map((w) => <div key={w} style={{ color: "var(--brass-500)" }}>! {w}</div>)}
          {(q.validationNotes ?? []).filter((n) => !report.errors.includes(n) && !report.warnings.includes(n)).map((n) => <div key={n} className="muted">• {n}</div>)}
        </div>
      )}

      <label className="lbl">Type</label>
      <select className="field" value={q.type} onChange={(e) => changeType(e.target.value as QuestionType)}>
        {TYPES.map((t) => <option key={t} value={t}>{t.replace("_", " ")}</option>)}
      </select>
      <label className="lbl">Question (Markdown, $LaTeX$ allowed)</label>
      <textarea className="field" rows={4} value={q.prompt} onChange={(e) => set({ prompt: e.target.value })} />
      <div className="card light small"><RichText text={q.prompt} /></div>

      {(q.type === "mcq_single" || q.type === "true_false" || q.type === "ordering") && (
        <>
          <label className="lbl">{q.type === "ordering" ? "Items in the correct order" : "Choices (select the correct one)"}</label>
          {choices.map((c, i) => (
            <div key={c.id} className="row" style={{ marginBottom: 6 }}>
              {q.type !== "ordering" && <input type="radio" name="key" aria-label={`Correct: ${c.text}`} checked={q.answer.choiceIds?.[0] === c.id} onChange={() => set({ answer: { choiceIds: [c.id] } })} style={{ width: 22, height: 22 }} />}
              {q.type === "ordering" && <span className="muted">{i + 1}.</span>}
              <input className="field grow" value={c.text} disabled={q.type === "true_false"} onChange={(e) => set({ choices: choices.map((x) => (x.id === c.id ? { ...x, text: e.target.value } : x)) })} />
              {q.type !== "true_false" && choices.length > 2 && (
                <button className="btn small ghost" aria-label="Remove choice" onClick={() => { const cs = choices.filter((x) => x.id !== c.id); set({ choices: cs, answer: q.type === "ordering" ? { order: cs.map((x) => x.id) } : { choiceIds: q.answer.choiceIds?.[0] === c.id ? [cs[0]!.id] : q.answer.choiceIds } }); }}>✕</button>
              )}
            </div>
          ))}
          {q.type !== "true_false" && choices.length < 6 && (
            <button className="btn small" onClick={() => { const cid = `c${Date.now()}`; const cs = [...choices, { id: cid, text: "" }]; set({ choices: cs, answer: q.type === "ordering" ? { order: cs.map((x) => x.id) } : q.answer }); }}>+ Add {q.type === "ordering" ? "item" : "choice"}</button>
          )}
        </>
      )}
      {(q.type === "identification" || q.type === "fill_blank") && (
        <>
          <label className="lbl">Accepted answers (one per line)</label>
          <textarea className="field" rows={3} value={(q.answer.textAccepted ?? []).join("\n")} onChange={(e) => set({ answer: { textAccepted: e.target.value.split("\n") } })} onBlur={() => set({ answer: { textAccepted: (q.answer.textAccepted ?? []).map((s) => s.trim()).filter(Boolean) } })} />
        </>
      )}
      {q.type === "numeric" && (
        <div className="row">
          <div className="grow"><label className="lbl">Answer</label><input className="field" type="number" step="any" value={q.answer.numeric?.value ?? 0} onChange={(e) => set({ answer: { ...q.answer, numeric: { ...q.answer.numeric, value: Number(e.target.value) } } })} /></div>
          <div className="grow"><label className="lbl">Tolerance (±)</label><input className="field" type="number" step="any" value={q.answer.numeric?.tolerance ?? ""} placeholder="exact" onChange={(e) => set({ answer: { ...q.answer, numeric: { value: q.answer.numeric?.value ?? 0, tolerance: e.target.value === "" ? undefined : Number(e.target.value) } } })} /></div>
        </div>
      )}

      <label className="lbl">Explanation</label>
      <textarea className="field" rows={3} value={q.explanation} onChange={(e) => set({ explanation: e.target.value })} />
      <div className="row">
        <div className="grow">
          <label className="lbl">Difficulty</label>
          <select className="field" value={q.difficulty} onChange={(e) => set({ difficulty: Number(e.target.value) as Question["difficulty"] })}>
            {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d}>{d}</option>)}
          </select>
        </div>
        <div className="grow">
          <label className="lbl">Topic</label>
          <input className="field" value={q.topicPath[q.topicPath.length - 1]} onChange={(e) => { const label = e.target.value; set({ topicPath: [...q.topicPath.slice(0, -1), label], topicId: `${q.reviewerId}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` }); }} />
        </div>
      </div>

      {q.sources.length > 0 && (
        <div className="card small" style={{ marginTop: 12 }}>
          <strong>Source</strong>
          {q.sources.map((s, i) => <div key={i} className="muted">{[s.section, s.page !== undefined ? `p. ${s.page}` : null].filter(Boolean).join(" · ")}{s.quote ? `: "${s.quote.slice(0, 220)}${s.quote.length > 220 ? "…" : ""}"` : ""}</div>)}
          {q.sources[0]?.documentId && <button className="btn small" style={{ marginTop: 6 }} onClick={() => setShowSource(true)}>View source page</button>}
        </div>
      )}

      <div className="row wrap" style={{ gap: 8, marginTop: 16 }}>
        <button className="btn primary grow" onClick={() => save()}>Save</button>
        <button className="btn teal grow" disabled={report.errors.length > 0} onClick={() => save({ approvalStatus: "approved" })}>Save &amp; approve</button>
        <button className="btn grow" onClick={() => save({ approvalStatus: "rejected" })}>Reject</button>
        <button className="btn danger grow" onClick={async () => { await store.deleteQuestions([q.id]); onBack(); }}>Delete</button>
      </div>
      {showSource && q.sources[0]?.documentId && <Suspense fallback={null}><SourceViewer documentId={q.sources[0].documentId} page={q.sources[0].page ?? 1} quote={q.sources[0].quote} onClose={() => setShowSource(false)} /></Suspense>}
    </div>
  );
}
