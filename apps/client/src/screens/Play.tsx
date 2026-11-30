import { useState } from "react";
import type { Nav } from "../App";
import { errorNotebook } from "@app/learning";
import { store, useStore } from "../lib/store";

export function Play({ nav }: { nav: Nav }) {
  const reviewers = useStore((s) => s.reviewers);
  const profile = useStore((s) => s.profile);
  useStore((s) => s.events);
  const [use, setUse] = useState({ headStart: false, scoreBooster: false });
  const [mode, setMode] = useState<"city" | "temple">(() => (localStorage.getItem("last-mode") as "city" | "temple") ?? "city");
  const pickMode = (m: "city" | "temple") => {
    setMode(m);
    localStorage.setItem("last-mode", m);
  };
  // how often questions come up in a run (kept for next time)
  const [pace, setPace] = useState<"easy" | "normal" | "hard">(() => (localStorage.getItem("quiz-pace") as "easy" | "normal" | "hard") ?? "normal");
  const pickPace = (p: "easy" | "normal" | "hard") => {
    setPace(p);
    localStorage.setItem("quiz-pace", p);
  };
  const [reviewerId, setReviewerId] = useState<string | null>(profile.lastReviewerId ?? reviewers[0]?.id ?? null);
  const pool = store.activePool(reviewerId);
  const notebook = errorNotebook(store.questionsOf(reviewerId), store.eventsOf(reviewerId));
  const isCse = reviewerId === "bundled-cse";

  return (
    <div className="screen">
      <h1>Play</h1>
      <label className="lbl" htmlFor="rev">Reviewer</label>
      <select id="rev" className="field" value={reviewerId ?? ""} onChange={(e) => setReviewerId(e.target.value || null)}>
        <option value="">Mixed (all reviewers)</option>
        {reviewers.map((r) => (
          <option key={r.id} value={r.id}>
            {r.title}
          </option>
        ))}
      </select>
      <p className="muted small">{pool.length} questions ready to play</p>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>▶ Runner</h2>
        <div className="mode-picker" role="radiogroup" aria-label="Game mode">
          <button role="radio" data-sfx="select" aria-checked={mode === "city"} className={`mode-card city ${mode === "city" ? "on" : ""}`} onClick={() => pickMode("city")}>
            <span className="mode-title">Neon City Run</span>
            <span className="mode-sub">3 lanes · trains · escape the patrol</span>
          </button>
          <button role="radio" data-sfx="select" aria-checked={mode === "temple"} className={`mode-card temple ${mode === "temple" ? "on" : ""}`} onClick={() => pickMode("temple")}>
            <span className="mode-title">The Lost Relic</span>
            <span className="mode-sub">turn at corners · escape the guardian</span>
          </button>
        </div>
        <p className="muted small">{mode === "city" ? "Dodge across three lanes through the neon rail district. Trip on debris twice in a row and the patrol catches you." : "Swipe left or right at corners to turn, or you'll fall. Stumble twice and the guardian catches you."} Crashes cost a heart; right answers win one back. Wrong answers never end your run.</p>
        <div className="lbl" id="pace-label" style={{ marginTop: 6 }}>Questions</div>
        <div className="pace-picker" role="radiogroup" aria-labelledby="pace-label">
          {([
            ["easy", "Easy", "a few, lots of time"],
            ["normal", "Normal", "the classic mix"],
            ["hard", "Hard", "quick-fire, every ~10 s"],
          ] as const).map(([id, title, sub]) => (
            <button key={id} role="radio" data-sfx="select" aria-checked={pace === id} className={`pace-card ${id} ${pace === id ? "on" : ""}`} onClick={() => pickPace(id)}>
              <span className="pace-title">{title}</span>
              <span className="pace-sub">{sub}</span>
            </button>
          ))}
        </div>
        {(profile.consumables.headStart > 0 || profile.consumables.scoreBooster > 0) && (
          <div className="small" style={{ margin: "8px 0" }}>
            {profile.consumables.headStart > 0 && (
              <label className="row" style={{ minHeight: 36 }}>
                <input type="checkbox" checked={use.headStart} onChange={(e) => setUse({ ...use, headStart: e.target.checked })} /> Use a head start (have {profile.consumables.headStart})
              </label>
            )}
            {profile.consumables.scoreBooster > 0 && (
              <label className="row" style={{ minHeight: 36 }}>
                <input type="checkbox" checked={use.scoreBooster} onChange={(e) => setUse({ ...use, scoreBooster: e.target.checked })} /> Use a score booster (have {profile.consumables.scoreBooster})
              </label>
            )}
          </div>
        )}
        <p className="muted small">🛹 {profile.consumables.boardRides} board rides · double-tap or press B to ride</p>
        <button className="btn primary block" disabled={!pool.length} onClick={() => nav({ name: "run", reviewerId, use, mode, pace })}>
          Start run
        </button>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Practice</h2>
        <p className="muted small">Calm question cards: due reviews, weak topics and new questions. Best for math and long items.</p>
        <button className="btn teal block" disabled={!pool.length} onClick={() => nav({ name: "practice", reviewerId, mode: "practice" })}>
          Practice 10
        </button>
        <div className="row" style={{ marginTop: 8 }}>
          <button className="btn grow" disabled={!pool.length} onClick={() => nav({ name: "practice", reviewerId, mode: "flashcards" })}>
            Flashcards
          </button>
          <button className="btn grow" disabled={!notebook.length} onClick={() => nav({ name: "practice", reviewerId, mode: "notebook" })}>
            Mistakes ({notebook.length})
          </button>
        </div>
      </div>

      {reviewerId && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Mock exam</h2>
          <p className="muted small">Timed, no feedback until you submit, then a full review and breakdown.</p>
          {isCse ? (
            <div className="row">
              <button className="btn grow" onClick={() => nav({ name: "mock", reviewerId, blueprint: "professional" })}>
                Professional
              </button>
              <button className="btn grow" onClick={() => nav({ name: "mock", reviewerId, blueprint: "subprofessional" })}>
                Subprofessional
              </button>
            </div>
          ) : (
            <button className="btn block" disabled={pool.length < 5} onClick={() => nav({ name: "mock", reviewerId, blueprint: "custom" })}>
              Start mock exam
            </button>
          )}
          {isCse && <p className="muted small">Practice questions only, not official CSC items. Area counts are illustrative.</p>}
        </div>
      )}
    </div>
  );
}
