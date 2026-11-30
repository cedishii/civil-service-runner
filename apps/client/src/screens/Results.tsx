import { useEffect, useState } from "react";
import type { RunResult } from "@app/contracts";
import { characterPortrait } from "@app/game";
import { characterModel } from "../lib/catalog";
import { CurrencyBar, Progress, SheetTitle } from "../components/GameUI";
import { GameIcon } from "../components/GameIcon";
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

  const best = Math.max(profile.bestDistance, result.distanceM);
  const newBest = result.distanceM >= profile.bestDistance && result.distanceM > 0;
  return (
    <div className="gx-sheet">
      <CurrencyBar />
      <SheetTitle sub={newBest ? "New best distance!" : `Best ${best.toLocaleString()} m`}>Run complete</SheetTitle>
      <div className="gx-split">
        <RunnerPortrait />
        <div>
          <div className="gx-stat"><div>Distance</div><div>{result.distanceM.toLocaleString()} m</div></div>
          <div className="gx-stat"><div>Coins</div><div>{result.quills.toLocaleString()} <GameIcon name="coin" size={30} /></div></div>
          <Progress value={result.distanceM} max={Math.max(1, best)} label={newBest ? "Best!" : `${result.distanceM.toLocaleString()}/${best.toLocaleString()} m`} />
        </div>
      </div>

      <div className="gx-panel">
        <h2>Knowledge</h2>
        {events.length ? (
          <>
            <div style={{ font: "900 1.6em var(--font-display)" }}>{correct}/{events.length} correct</div>
            <Progress value={correct} max={events.length} />
            {[...byTopic.values()].map((t) => (
              <div key={t.label} className="row spread small" style={{ marginTop: 4 }}>
                <span>{t.label}</span>
                <span>{t.ok}/{t.n}</span>
              </div>
            ))}
            {nextDue && <p className="small" style={{ opacity: 0.75 }}>Next review: {formatDue(nextDue)}</p>}
          </>
        ) : (
          <p className="small">No questions this run. Run further to reach your first gate (about 150 m).</p>
        )}
      </div>

      {mistakes.length > 0 && (
        <div className="gx-panel">
          <h2>Review your mistakes</h2>
          {mistakes.map((q, i) => (
            <div key={`${q.id}-${i}`} style={{ padding: "8px 0", borderTop: i ? "2px dashed #c9d4ff" : undefined }}>
              <RichText text={q.prompt} />
              <p style={{ margin: "6px 0" }}>
                <strong>Answer:</strong> <RichText text={correctAnswerText(q)} className="inline" />
              </p>
              {q.explanation && <RichText className="small" text={q.explanation} />}
            </div>
          ))}
        </div>
      )}

      <div className="gx-panel small">
        Score {result.score.toLocaleString()}
        {result.guardiansDefeated > 0 && ` · ${result.guardiansDefeated} guardian${result.guardiansDefeated > 1 ? "s" : ""} defeated`}
        {perf && <div style={{ opacity: 0.7 }}>{perf}</div>}
      </div>

      <div className="gx-actions">
        <button className="gx-blue" aria-label="Home" onClick={onHome}><GameIcon name="home" size={38} /></button>
        {mistakes.length > 0 && <button className="gx-blue" onClick={onMistakes}>Practice mistakes</button>}
        <button className="gx-buy" onClick={onAgain}>Run again</button>
      </div>
    </div>
  );
}

/** The equipped runner, standing proud next to the score. */
function RunnerPortrait() {
  const profile = useStore((s) => s.profile);
  const [src, setSrc] = useState<string | null>(null);
  const model = characterModel(profile.equipped);
  useEffect(() => {
    let live = true;
    void characterPortrait(`${import.meta.env.BASE_URL}assets/characters/${model}.glb`).then((u) => live && setSrc(u));
    return () => {
      live = false;
    };
  }, [model]);
  return <div style={{ display: "grid", placeItems: "center", minHeight: 220, background: "radial-gradient(ellipse at 50% 92%, #8ea2ee66 0 30%, transparent 32%)" }}>{src && <img src={src} alt="Your runner" style={{ height: 230 }} />}</div>;
}

export function formatDue(d: Date): string {
  const mins = Math.round((d.getTime() - Date.now()) / 60000);
  if (mins < 60) return mins <= 1 ? "in a minute" : `in ${mins} minutes`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `in ${hours} hour${hours > 1 ? "s" : ""}`;
  const days = Math.round(hours / 24);
  return `in ${days} day${days > 1 ? "s" : ""}`;
}
