import type { RunResult } from "@app/contracts";
import { correctAnswerText } from "@app/questions";
import { RichText } from "../components/RichText";
import { store, useStore } from "../lib/store";

/** Knowledge report first, then the run score (GAME_DESIGN §6). */
export function Results({ result, perf, onAgain, onMistakes, onHome }: { result: RunResult; perf?: string; onAgain: () => void; onMistakes: () => void; onHome: () => void }) {
  const events = useStore((s) => s.events).filter((e) => e.runId === result.runId);
  const profile = useStore((s) => s.profile);
  const qById = new Map(store.state.questions.map((q) => [q.id, q]));
  const correct = events.filter((e) => e.correct).length;
  const byTopic = new Map<string, { label: string; n: number; ok: number }>();
  for (const e of events) {
    const q = qById.get(e.questionId);
    if (!q) continue;
    const t = byTopic.get(q.topicId) ?? { label: q.topicPath.join(" › "), n: 0, ok: 0 };
    t.n++;
    if (e.correct) t.ok++;
    byTopic.set(q.topicId, t);
  }
  const mistakes = events.filter((e) => !e.correct).map((e) => qById.get(e.questionId)).filter((q) => !!q);
  const nextDue = events
    .map((e) => store.state.cards.get(e.questionId)?.due)
    .filter((d): d is Date => !!d)
    .sort((a, b) => a.getTime() - b.getTime())[0];

  return (
    <div className="app">
      <div className="screen results">
        <h1>Run complete</h1>
        <div className="card">
          <div className="muted small">Knowledge</div>
          {events.length ? (
            <>
              <div className="big">
                {correct}/{events.length} correct
              </div>
              <div className="bar" style={{ margin: "8px 0" }}>
                <span style={{ width: `${(correct / events.length) * 100}%` }} />
              </div>
              {[...byTopic.values()].map((t) => (
                <div key={t.label} className="row spread small">
                  <span>{t.label}</span>
                  <span>
                    {t.ok}/{t.n}
                  </span>
                </div>
              ))}
              {nextDue && <p className="muted small">Next review: {formatDue(nextDue)}</p>}
            </>
          ) : (
            <p className="muted">No questions this run. Run further to reach your first gate (about 150 m).</p>
          )}
        </div>

        {mistakes.length > 0 && (
          <>
            <h2>Review your mistakes</h2>
            {mistakes.map((q, i) => (
              <div key={`${q.id}-${i}`} className="card light">
                <RichText text={q.prompt} />
                <p style={{ margin: "6px 0" }}>
                  <strong>Answer:</strong> <RichText text={correctAnswerText(q)} className="inline" />
                </p>
                {q.explanation && <RichText className="small" text={q.explanation} />}
              </div>
            ))}
          </>
        )}

        <div className="card">
          <div className="muted small">Run</div>
          <div className="row spread" style={{ marginTop: 6 }}>
            <span className="big">{result.distanceM} m</span>
            <span style={{ color: "var(--brass-500)", fontWeight: 800 }}>✒ {result.quills}</span>
          </div>
          <div className="muted small">
            Score {result.score} · Best {profile.bestDistance} m {result.distanceM >= profile.bestDistance && result.distanceM > 0 ? "· New best!" : ""}
            {result.guardiansDefeated > 0 && ` · ${result.guardiansDefeated} guardian${result.guardiansDefeated > 1 ? "s" : ""} defeated`}
          </div>
          {perf && <div className="muted small">{perf}</div>}
        </div>

        <button className="btn primary block" onClick={onAgain}>
          Run again
        </button>
        {mistakes.length > 0 && (
          <button className="btn teal block" style={{ marginTop: 8 }} onClick={onMistakes}>
            Practice mistakes
          </button>
        )}
        <button className="btn ghost block" style={{ marginTop: 8 }} onClick={onHome}>
          Home
        </button>
      </div>
    </div>
  );
}

export function formatDue(d: Date): string {
  const mins = Math.round((d.getTime() - Date.now()) / 60000);
  if (mins < 60) return mins <= 1 ? "in a minute" : `in ${mins} minutes`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `in ${hours} hour${hours > 1 ? "s" : ""}`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days > 1 ? "s" : ""}`;
}
