import { useState } from "react";
import type { RunResult } from "@app/contracts";
import { RunScreen, type RunSettings } from "./screens/RunScreen";
import { APP_DISPLAY_NAME } from "./config";

const BEST_KEY = "best-distance";

export function App() {
  const [running, setRunning] = useState(false);
  const [last, setLast] = useState<{ r: RunResult; perf: string } | null>(null);
  const [best, setBest] = useState(() => Number(localStorage.getItem(BEST_KEY) ?? 0));
  const settings: RunSettings = { quality: "medium", calmMode: false, showFps: true, onScreenButtons: false };

  if (running)
    return (
      <RunScreen
        provider={null}
        walletQuills={0}
        settings={settings}
        onFinish={(r, _spent, perf) => {
          setRunning(false);
          setLast({ r, perf: `${perf.fps} fps · p95 ${perf.p95Ms} ms · ${perf.passesGate ? "passes" : "fails"} the 18 ms gate` });
          if (r.distanceM > best) {
            setBest(r.distanceM);
            localStorage.setItem(BEST_KEY, String(r.distanceM));
          }
        }}
      />
    );
  return (
    <div className="app">
      <div className="screen">
        <h1>{APP_DISPLAY_NAME}</h1>
        <div className="card">
          <p>Swipe or use the arrow keys: ← → change lanes, ↑ jump, ↓ slide. Esc pauses.</p>
          <button className="btn primary block" onClick={() => setRunning(true)}>Run</button>
          <p className="muted small">Best: {best} m</p>
        </div>
        {last && (
          <div className="card">
            <h2>Last run</h2>
            <p>{last.r.distanceM} m · ✒ {last.r.quills} · score {last.r.score}</p>
            <p className="muted small">{last.perf}</p>
          </div>
        )}
      </div>
    </div>
  );
}
