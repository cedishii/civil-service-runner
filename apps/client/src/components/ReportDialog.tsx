import { useState } from "react";
import { store } from "../lib/store";

const REASONS = [
  ["wrong_answer", "The answer is wrong"],
  ["ambiguous", "More than one answer is correct / unclear"],
  ["typo", "Typo or formatting problem"],
  ["offensive", "Offensive or inappropriate"],
  ["other", "Something else"],
] as const;

/** In-app report (Google Play AI-content rule). Reporting pulls the question from study pools. */
export function ReportDialog({ questionId, onClose }: { questionId: string; onClose: () => void }) {
  const [reason, setReason] = useState<string>("wrong_answer");
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  return (
    <div className="overlay" style={{ position: "fixed", zIndex: 50 }}>
      <div className="card" style={{ width: "100%", maxWidth: 420 }}>
        <h2 style={{ marginTop: 0 }}>Report this question</h2>
        {sent ? (
          <>
            <p>Thanks. This question is out of your study sessions until you review it in its reviewer.</p>
            <button className="btn primary block" onClick={onClose}>Close</button>
          </>
        ) : (
          <>
            {REASONS.map(([id, label]) => (
              <label key={id} className="row" style={{ margin: "8px 0" }}>
                <input type="radio" name="reason" checked={reason === id} onChange={() => setReason(id)} /> {label}
              </label>
            ))}
            <textarea className="field" rows={3} placeholder="Details (optional)" value={note} onChange={(e) => setNote(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn ghost grow" onClick={onClose}>Cancel</button>
              <button
                className="btn primary grow"
                onClick={async () => {
                  await store.report(questionId, reason, note);
                  setSent(true);
                }}
              >
                Send report
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
