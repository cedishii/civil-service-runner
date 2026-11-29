import { useEffect, useMemo, useState } from "react";
import { audio } from "../lib/audio";
import type { RunResult } from "@app/contracts";
import { SessionProvider, buildSession } from "@app/learning";
import type { Nav } from "../App";
import { store, useStore } from "../lib/store";
import { RunScreen } from "./RunScreen";
import { Results } from "./Results";
import { ReportDialog } from "../components/ReportDialog";
import { checkAchievements, grant } from "../lib/achievements";
import { characterModel, cosmeticsFor, loadoutFor } from "../lib/catalog";

/** Builds a session pack, runs the game, then shows the knowledge report and run score. */
export function RunFlow({ reviewerId, nav, mode = "city", use = { headStart: false, scoreBooster: false } }: { reviewerId: string | null; nav: Nav; mode?: "city" | "temple"; use?: { headStart: boolean; scoreBooster: boolean } }) {
  // each mode has its own soundtrack; it keeps playing through revives and "run again"
  useEffect(() => audio.setMusic(mode), [mode]);
  const settings = useStore((s) => s.settings);
  const profile = useStore((s) => s.profile);
  const [runKey, setRunKey] = useState(0);
  const [done, setDone] = useState<{ result: RunResult; perf: string } | null>(null);
  const [reporting, setReporting] = useState<string | null>(null);

  const session = useMemo(() => {
    const runId = `run-${Date.now()}-${runKey}`;
    const pool = store.activePool(reviewerId);
    const plan = buildSession({ questions: pool, cards: store.state.cards, events: store.eventsOf(reviewerId), scheduler: store.scheduler, now: new Date(), size: 40 });
    const provider = new SessionProvider(
      plan.items,
      (q, correct, input, responseMs, shown, encounter) => {
        void store.recordAnswer({
          question: q,
          input,
          correct,
          responseMs,
          mode: "runner",
          encounter,
          runId,
          choicesCount: shown.length,
          timeAllowanceMs: null,
        });
      },
      Math.random,
      pool,
    );
    return { runId, provider: pool.length ? provider : null };
    // a new session per run
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runKey, reviewerId]);

  // consumables apply to the first run only; "Run again" uses whatever is still owned
  const runLoadout = useMemo(() => loadoutFor(store.state.profile, runKey === 0 ? use : { headStart: false, scoreBooster: false }), [runKey, use]);

  if (done)
    return (
      <Results
        result={done.result}
        perf={settings.showFps ? done.perf : undefined}
        onAgain={() => {
          setDone(null);
          setRunKey((k) => k + 1);
        }}
        onMistakes={() => nav({ name: "practice", reviewerId, mode: "notebook" })}
        onHome={() => nav({ name: "tab", tab: "home" })}
      />
    );

  return (
    <>
      <RunScreen
        key={runKey}
        runId={session.runId}
        provider={session.provider}
        walletQuills={profile.quills}
        settings={settings}
        cosmetics={cosmeticsFor(profile.equipped)}
        loadout={runLoadout}
        characterModel={characterModel(profile.equipped)}
        mode={mode}
        onReport={(id) => setReporting(id)}
        onFinish={async (result, walletSpent, perf, boardRidesUsed) => {
          const newBest = result.distanceM > store.state.profile.bestDistance && result.distanceM > 200;
          audio.cue(newBest ? "victory" : "gameover");
          await store.finishRun(result, reviewerId, walletSpent, { boardRides: boardRidesUsed, headStart: !!runLoadout.startShield, scoreBooster: (runLoadout.startMultiplier ?? 1) > 1 });
          if (result.guardiansDefeated > 0) await grant(["guardian"]);
          await checkAchievements();
          setDone({ result, perf: `${perf.fps} fps · p95 ${perf.p95Ms} ms · ${perf.passesGate ? "meets" : "misses"} the 18 ms target` });
        }}
      />
      {reporting && <ReportDialog questionId={reporting} onClose={() => setReporting(null)} />}
    </>
  );
}
