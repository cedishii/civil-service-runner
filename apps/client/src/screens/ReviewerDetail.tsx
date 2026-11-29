import { useMemo, useState } from "react";
import type { Question } from "@app/contracts";
import { validateStructure } from "@app/questions";
import type { Nav } from "../App";
import { RichText } from "../components/RichText";
import { pct, useAnalytics } from "../lib/derived";
import { store, useStore } from "../lib/store";
import { Toggle } from "./Profile";

type TabId = "outline" | "questions" | "documents" | "settings";
const STATUS_CHIP: Record<string, string> = { validated: "ok", needs_review: "warn", low_confidence: "warn", failed_validation: "bad" };

export function ReviewerDetail({ id, nav }: { id: string; nav: Nav }) {
  const reviewer = useStore((s) => s.reviewers.find((r) => r.id === id));
  const questions = useStore((s) => s.questions);
  const documents = useStore((s) => s.documents).filter((d) => d.reviewerId === id);
  const a = useAnalytics(id);
  const [tab, setTab] = useState<TabId>("outline");
  const [filter, setFilter] = useState<{ status: string; topic: string; search: string }>({ status: "all", topic: "all", search: "" });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [limit, setLimit] = useState(50);
  const mine = useMemo(() => questions.filter((q) => q.reviewerId === id), [questions, id]);
  const topics = useMemo(() => {
    const m = new Map<string, { label: string; n: number }>();
    for (const q of mine) m.set(q.topicId, { label: q.topicPath.join(" › "), n: (m.get(q.topicId)?.n ?? 0) + 1 });
    return [...m.entries()];
  }, [mine]);

  if (!reviewer) return <div className="screen"><p>Reviewer not found.</p></div>;

  const filtered = mine.filter((q) => {
    if (filter.topic !== "all" && q.topicId !== filter.topic) return false;
    if (filter.status === "unreviewed" && q.approvalStatus !== "unreviewed") return false;
    if (filter.status !== "all" && filter.status !== "unreviewed" && q.validationStatus !== filter.status) return false;
    if (filter.search && !q.prompt.toLowerCase().includes(filter.search.toLowerCase())) return false;
    return true;
  });
  const counts = {
    validated: mine.filter((q) => q.validationStatus === "validated").length,
    needs_review: mine.filter((q) => q.validationStatus === "needs_review").length,
    low_confidence: mine.filter((q) => q.validationStatus === "low_confidence").length,
    failed_validation: mine.filter((q) => q.validationStatus === "failed_validation").length,
    unreviewed: mine.filter((q) => q.approvalStatus === "unreviewed").length,
  };

  const bulk = async (patch: Partial<Question>) => {
    const now = new Date().toISOString();
    await store.saveQuestions(mine.filter((q) => selected.has(q.id)).map((q) => ({ ...q, ...patch, updatedAt: now })));
    setSelected(new Set());
  };
  const approveValidated = async () => {
    const now = new Date().toISOString();
    await store.saveQuestions(mine.filter((q) => q.validationStatus === "validated" && q.approvalStatus === "unreviewed").map((q) => ({ ...q, approvalStatus: "approved" as const, updatedAt: now })));
  };
  const addManual = async () => {
    const now = new Date().toISOString();
    const q: Question = {
      id: `${id}-u${Date.now()}`,
      reviewerId: id,
      topicId: `${id}-general`,
      topicPath: [reviewer.title, "General"],
      type: "mcq_single",
      difficulty: 2,
      prompt: "New question",
      choices: [{ id: "a", text: "Option A" }, { id: "b", text: "Option B" }, { id: "c", text: "Option C" }],
      answer: { choiceIds: ["a"] },
      explanation: "",
      origin: "user",
      sources: [],
      validationStatus: "needs_review",
      approvalStatus: "unreviewed",
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    await store.saveQuestions([{ ...q, validationStatus: validateStructure(q).status }]);
    nav({ name: "question", id: q.id, back: { name: "reviewer", id } });
  };

  return (
    <div className="screen">
      <button className="btn ghost small" onClick={() => nav({ name: "tab", tab: "reviewers" })}>← Reviewers</button>
      <h1 style={{ marginBottom: 4 }}>{reviewer.title}</h1>
      {reviewer.description && <p className="muted small">{reviewer.description}</p>}
      {reviewer.attribution && <p className="muted small">{reviewer.attribution}</p>}
      <div className="row wrap" style={{ gap: 8, margin: "8px 0" }}>
        <button className="btn primary small" onClick={() => nav({ name: "run", reviewerId: id })} disabled={!a.pool.length}>▶ Run</button>
        <button className="btn teal small" onClick={() => nav({ name: "practice", reviewerId: id, mode: "practice" })} disabled={!a.pool.length}>Practice</button>
        <button className="btn small" onClick={() => nav({ name: "import", reviewerId: id })}>Import</button>
        <button className="btn small" onClick={() => nav({ name: "plan", reviewerId: id })}>Study plan</button>
        <button className="btn small" onClick={() => nav({ name: "assistant", reviewerId: id })}>Assistant</button>
      </div>

      <div className="row" role="tablist" style={{ gap: 4, margin: "12px 0", overflowX: "auto" }}>
        {(["outline", "questions", "documents", "settings"] as TabId[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`btn small ${tab === t ? "primary" : "ghost"}`} onClick={() => setTab(t)} style={{ textTransform: "capitalize" }}>{t}</button>
        ))}
      </div>

      {tab === "outline" && (
        <>
          {a.topics.length === 0 && <p className="muted">No active questions yet. Import a document or approve questions.</p>}
          {a.topics.map((t) => (
            <div key={t.topicId} className="card">
              <div className="row spread">
                <span>{t.label}</span>
                <span className="muted small">{t.total} active</span>
              </div>
              <div className="row small spread"><span>Mastery {pct(t.mastery)}</span><span className="muted">{t.level}</span></div>
              <div className="bar"><span style={{ width: `${(t.mastery ?? 0) * 100}%` }} /></div>
              <button className="btn small ghost" style={{ marginTop: 8 }} onClick={() => nav({ name: "practice", reviewerId: id, mode: "practice", topicIds: [t.topicId] })}>Practise this topic</button>
            </div>
          ))}
        </>
      )}

      {tab === "questions" && (
        <>
          <div className="card small">
            <span className="chip ok">{counts.validated} validated</span> <span className="chip warn">{counts.needs_review} need review</span> <span className="chip warn">{counts.low_confidence} low confidence</span> <span className="chip bad">{counts.failed_validation} failed</span> <span className="chip info">{counts.unreviewed} unreviewed</span>
            {counts.unreviewed > 0 && (
              <button className="btn small primary block" style={{ marginTop: 8 }} onClick={approveValidated}>Approve all validated ({mine.filter((q) => q.validationStatus === "validated" && q.approvalStatus === "unreviewed").length})</button>
            )}
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            <select className="field grow" style={{ width: "auto" }} value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })} aria-label="Status filter">
              <option value="all">All statuses</option>
              <option value="unreviewed">Unreviewed</option>
              <option value="validated">Validated</option>
              <option value="needs_review">Needs review</option>
              <option value="low_confidence">Low confidence</option>
              <option value="failed_validation">Failed validation</option>
            </select>
            <select className="field grow" style={{ width: "auto" }} value={filter.topic} onChange={(e) => setFilter({ ...filter, topic: e.target.value })} aria-label="Topic filter">
              <option value="all">All topics</option>
              {topics.map(([tid, t]) => <option key={tid} value={tid}>{t.label} ({t.n})</option>)}
            </select>
          </div>
          <input className="field" style={{ marginTop: 8 }} placeholder="Search questions" value={filter.search} onChange={(e) => setFilter({ ...filter, search: e.target.value })} />
          <div className="row spread" style={{ margin: "10px 0" }}>
            <span className="muted small">{filtered.length} shown · {selected.size} selected</span>
            <button className="btn small" onClick={addManual}>+ Write a question</button>
          </div>
          {selected.size > 0 && (
            <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
              <button className="btn small teal" onClick={() => bulk({ approvalStatus: "approved" })}>Approve</button>
              <button className="btn small" onClick={() => bulk({ approvalStatus: "rejected" })}>Reject</button>
              <button className="btn small danger" onClick={async () => { await store.deleteQuestions([...selected]); setSelected(new Set()); }}>Delete</button>
              <button className="btn small ghost" onClick={() => setSelected(new Set(filtered.map((q) => q.id)))}>Select all shown</button>
            </div>
          )}
          {filtered.slice(0, limit).map((q) => (
            <div key={q.id} className="card" style={{ padding: 12 }}>
              <div className="row" style={{ alignItems: "flex-start" }}>
                <input type="checkbox" aria-label="Select" checked={selected.has(q.id)} onChange={(e) => { const s = new Set(selected); if (e.target.checked) s.add(q.id); else s.delete(q.id); setSelected(s); }} style={{ width: 20, height: 20, marginTop: 2 }} />
                <button className="grow" style={{ background: "none", border: 0, textAlign: "left", padding: 0 }} onClick={() => nav({ name: "question", id: q.id, back: { name: "reviewer", id } })}>
                  <RichText text={q.prompt.length > 160 ? q.prompt.slice(0, 157) + "…" : q.prompt} />
                  <div className="row wrap small" style={{ gap: 6, marginTop: 6 }}>
                    <span className={`chip ${STATUS_CHIP[q.validationStatus]}`}>{q.validationStatus.replace("_", " ")}</span>
                    <span className={`chip ${q.approvalStatus === "approved" ? "ok" : q.approvalStatus === "rejected" ? "bad" : "info"}`}>{q.approvalStatus}</span>
                    <span className="chip">{q.type.replace("_", " ")}</span>
                    <span className="muted">{q.topicPath[q.topicPath.length - 1]}{q.sources[0]?.page ? ` · p. ${q.sources[0].page}` : ""}</span>
                  </div>
                </button>
              </div>
            </div>
          ))}
          {filtered.length > limit && <button className="btn block" onClick={() => setLimit(limit + 100)}>Show more</button>}
        </>
      )}

      {tab === "documents" && (
        <>
          {documents.length === 0 && <p className="muted">No documents yet.</p>}
          {documents.map((d) => (
            <div key={d.id} className="card">
              <div className="row spread">
                <strong>{d.filename}</strong>
                <span className={`chip ${d.status === "completed" ? "ok" : d.status === "failed" ? "bad" : "warn"}`}>{d.status.replace("_", " ")}</span>
              </div>
              <div className="muted small">{d.pageCount} pages · {(d.sizeBytes / 1024 / 1024).toFixed(1)} MB · {new Date(d.createdAt).toLocaleDateString()}</div>
              {d.report && (
                <div className="small" style={{ marginTop: 8 }}>
                  <div>{d.report.extractedQuestions} extracted · {d.report.generatedQuestions} generated · {d.report.validated} validated · {d.report.needsReview} need review · {d.report.failed} failed · {d.report.duplicatesRemoved} duplicates removed</div>
                  {d.report.unreadablePages.length > 0 && <div style={{ color: "var(--coral-500)" }}>Could not read reliably: page{d.report.unreadablePages.length > 1 ? "s" : ""} {d.report.unreadablePages.join(", ")}</div>}
                  {d.report.chapters.map((c, i) => (
                    <div key={i} className="row spread"><span>{c.title}</span><span className={`chip ${c.status === "completed" ? "ok" : c.status === "failed" ? "bad" : "warn"}`}>{c.status === "completed" ? `${c.questions} q` : c.status}</span></div>
                  ))}
                  {d.report.notes.map((n, i) => <div key={i} className="muted">{n}</div>)}
                </div>
              )}
              <button className="btn small danger" style={{ marginTop: 8 }} onClick={() => store.deleteDocument(d.id)}>Delete document and its questions</button>
            </div>
          ))}
        </>
      )}

      {tab === "settings" && (
        <div className="card stack">
          <label className="lbl">Name</label>
          <input className="field" value={reviewer.title} onChange={(e) => store.saveReviewer({ ...reviewer, title: e.target.value })} />
          <Toggle label="Use validated questions before I review them" value={reviewer.useValidatedUnreviewed} onChange={(v) => store.saveReviewer({ ...reviewer, useValidatedUnreviewed: v })} />
          <p className="muted small">Low-confidence and failed questions are never used, whatever this setting.</p>
          <button className="btn danger block" onClick={async () => { if (confirm(`Delete "${reviewer.title}" with all its questions, documents and progress?`)) { await store.deleteReviewer(id); nav({ name: "tab", tab: "reviewers" }); } }}>Delete reviewer</button>
        </div>
      )}
    </div>
  );
}
