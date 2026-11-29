import { useState } from "react";
import type { Nav } from "../App";
import { pct, useAnalytics } from "../lib/derived";
import { store, useStore, type Reviewer } from "../lib/store";

export function Reviewers({ nav }: { nav: Nav }) {
  const reviewers = useStore((s) => s.reviewers);
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");

  const create = async () => {
    if (!title.trim()) return;
    const r: Reviewer = { id: `rev-${Date.now()}`, title: title.trim(), description: "", bundled: false, useValidatedUnreviewed: false, createdAt: new Date().toISOString() };
    await store.saveReviewer(r);
    setTitle("");
    setCreating(false);
    nav({ name: "import", reviewerId: r.id });
  };

  return (
    <div className="screen">
      <div className="row spread">
        <h1>My Reviewers</h1>
        <button className="btn primary small" onClick={() => setCreating(true)}>+ New</button>
      </div>
      {creating && (
        <div className="card">
          <label className="lbl" htmlFor="rt">Reviewer name</label>
          <input id="rt" className="field" autoFocus placeholder="e.g. Data Structures, Biology 101" value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && create()} />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn ghost grow" onClick={() => setCreating(false)}>Cancel</button>
            <button className="btn primary grow" disabled={!title.trim()} onClick={create}>Create and import</button>
          </div>
        </div>
      )}
      {reviewers.map((r) => (
        <ReviewerCard key={r.id} r={r} onOpen={() => nav({ name: "reviewer", id: r.id })} />
      ))}
    </div>
  );
}

function ReviewerCard({ r, onOpen }: { r: Reviewer; onOpen: () => void }) {
  const a = useAnalytics(r.id);
  const all = store.questionsOf(r.id);
  const docs = store.state.documents.filter((d) => d.reviewerId === r.id);
  const processing = docs.filter((d) => d.status === "processing").length;
  const review = all.filter((q) => q.validationStatus === "needs_review" || q.approvalStatus === "unreviewed").length;
  return (
    <button className="card" style={{ width: "100%", border: 0, textAlign: "left" }} onClick={onOpen}>
      <div className="row spread">
        <strong>{r.title}</strong>
        {r.bundled && <span className="chip info">Built-in</span>}
      </div>
      <div className="muted small" style={{ margin: "4px 0 8px" }}>
        {a.pool.length} active · {all.length} total questions · {docs.length} document{docs.length === 1 ? "" : "s"}
        {processing > 0 && ` · ${processing} processing`}
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="chip ok">Mastery {pct(a.overall)}</span>
        {review > 0 && <span className="chip warn">{review} to review</span>}
      </div>
    </button>
  );
}
