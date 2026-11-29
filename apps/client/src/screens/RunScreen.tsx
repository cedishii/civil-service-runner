import { useEffect, useRef, useState } from "react";
import type { AnswerFeedback, GameQuestion, QuestionProvider, RunResult } from "@app/contracts";
import { FrameStats, GameView, RunSimulation, attachInput, type Cosmetics, type Encounter, type Intent, type Loadout, type Quality } from "@app/game";
import { QuestionCard } from "../components/QuestionCard";
import { RichText } from "../components/RichText";

export interface RunSettings {
  quality: Quality;
  calmMode: boolean;
  showFps: boolean;
  onScreenButtons: boolean;
}

interface Props {
  runId: string;
  provider: QuestionProvider | null;
  walletQuills: number;
  settings: RunSettings;
  onFinish: (result: RunResult, walletSpent: number, perf: ReturnType<FrameStats["summary"]>, boardRidesUsed: number) => void;
  onReport?: (questionId: string) => void;
  cosmetics?: Cosmetics;
  loadout?: Loadout;
}

interface Hud {
  distance: number;
  quills: number;
  multiplier: number;
  shield: boolean;
  magnet: boolean;
  double: boolean;
  fps: string;
  board: number; // seconds left on the board, 0 = not riding
  rides: number;
}

type Toast = { text: string; kind: "ok" | "bad" | "info"; id: number };

export function RunScreen({ runId, provider, walletQuills, settings, onFinish, onReport, cosmetics, loadout }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<RunSimulation | null>(null);
  const finished = useRef(false);
  const [hud, setHud] = useState<Hud>({ distance: 0, quills: 0, multiplier: 1, shield: false, magnet: false, double: false, fps: "", board: 0, rides: 0 });
  const [state, setState] = useState<RunSimulation["state"]>("running");
  const [gate, setGate] = useState<Encounter | null>(null);
  const [card, setCard] = useState<{ q: GameQuestion; enc: Encounter } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [canRevive, setCanRevive] = useState(false);
  const statsRef = useRef(new FrameStats());

  const showToast = (text: string, kind: Toast["kind"]) => {
    const id = Date.now() + Math.random();
    setToast({ text, kind, id });
    setTimeout(() => setToast((t) => (t?.id === id ? null : t)), 1400);
  };

  useEffect(() => {
    const canvas = canvasRef.current!;
    const seed = Math.random().toString(36).slice(2, 10);
    const sim = new RunSimulation({
      seed,
      runId,
      provider: provider ?? { next: () => null },
      encounterSpacing: provider ? [220, 320] : null,
      calmMode: settings.calmMode,
      startQuills: walletQuills,
      loadout,
    });
    simRef.current = sim;
    // end-to-end tests can reach the running simulation (off unless this flag is set)
    if (localStorage.getItem("e2e-hooks") === "1") (window as unknown as { __sim?: RunSimulation }).__sim = sim;
    const view = new GameView(canvas, sim, settings.quality, cosmetics);
    const resize = () => view.resize(canvas.clientWidth, canvas.clientHeight);
    resize();
    window.addEventListener("resize", resize);

    const off = sim.on((e) => {
      switch (e.type) {
        case "gateShown":
          setGate(e.encounter);
          break;
        case "gateResolved":
          setGate(null);
          showToast(e.correct ? "Correct! +quills" : `Answer: ${e.feedback.correctAnswerText}`, e.correct ? "ok" : "bad");
          break;
        case "questionShown":
          setCard({ q: e.question, enc: e.encounter });
          break;
        case "guardianResult":
          showToast(e.defeated ? `Guardian defeated! ${e.correct}/${e.total}` : `The guardian retreats (${e.correct}/${e.total})`, e.defeated ? "ok" : "info");
          break;
        case "powerup":
          showToast({ magnet: "Magnet!", shield: "Shield!", double: "Double quills!" }[e.kind], "info");
          break;
        case "boardStart":
          showToast("Board!", "info");
          break;
        case "boardEnd":
          if (e.reason === "crash") showToast("Your board saved you!", "info");
          break;
        case "shieldUsed":
          showToast(e.reason === "crash" ? "Shield saved you!" : "Shield absorbed the miss", "info");
          break;
        case "crash":
          setCanRevive(sim.canRevive());
          break;
      }
      setState(sim.state);
    });

    const detach = attachInput(canvas, (i: Intent) => sim.input(i), () => {
      sim.pause();
      setState(sim.state);
    });

    let last = performance.now();
    let raf = 0;
    let hudTimer = 0;
    const loop = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      statsRef.current.add(dt * 1000);
      sim.update(dt);
      view.render(dt);
      hudTimer += dt;
      if (hudTimer > 0.1) {
        hudTimer = 0;
        const s = statsRef.current.summary();
        setHud({
          distance: Math.round(sim.z),
          quills: sim.quills,
          multiplier: sim.multiplier,
          shield: sim.shield,
          magnet: sim.magnetT > 0,
          double: sim.doubleT > 0,
          fps: settings.showFps ? `${s.fps} fps · p95 ${s.p95Ms} ms` : "",
          board: Math.ceil(sim.boardT),
          rides: sim.boardChargesLeft,
        });
        setState(sim.state);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      off();
      detach();
      window.removeEventListener("resize", resize);
      view.dispose();
    };
    // the run is created once per mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sim = simRef.current;
  const finish = () => {
    if (!sim || finished.current) return;
    finished.current = true;
    onFinish(sim.endRun(), sim.walletSpent, statsRef.current.summary(), sim.boardChargesUsed);
  };
  const intent = (i: Intent) => sim?.input(i);

  return (
    <div className="run">
      <canvas ref={canvasRef} aria-label="Runner game. Swipe or use arrow keys." />
      <div className="hud">
        <button
          className="pill"
          aria-label="Pause"
          onClick={() => {
            sim?.pause();
            setState(sim?.state ?? "paused");
          }}
        >
          ❚❚
        </button>
        <div className="stats">
          <span className="pill">{hud.distance} m</span>
          <span className="pill" style={{ color: "var(--brass-500)" }}>
            ✒ {hud.quills} {hud.multiplier > 1 && <small>×{hud.multiplier}</small>}
          </span>
          {loadout?.board && (
            <button className="pill" style={{ border: 0, color: hud.board ? "var(--teal-500)" : undefined }} aria-label="Ride board" disabled={!hud.rides && !hud.board} onClick={() => intent("board")}>
              🛹 {hud.board ? `${hud.board}s` : `×${hud.rides}`}
            </button>
          )}
          {(hud.shield || hud.magnet || hud.double) && (
            <span className="pill small">
              {hud.shield && "🛡 "}
              {hud.magnet && "🧲 "}
              {hud.double && "×2"}
            </span>
          )}
        </div>
      </div>

      {gate?.question && state === "running" && (
        <div className="banner" aria-live="assertive">
          <div className="topic">{gate.question.topicLabel} · run into your answer</div>
          <RichText text={gate.question.prompt} />
        </div>
      )}
      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
      {settings.showFps && <div className="fps">{hud.fps}</div>}

      {settings.onScreenButtons && state === "running" && (
        <div style={{ position: "absolute", bottom: 16, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 10 }}>
          {(["left", "jump", "slide", "right"] as Intent[]).map((i) => (
            <button key={i} className="btn" style={{ background: "#252b48cc", minWidth: 64 }} onPointerDown={() => intent(i)} aria-label={i}>
              {({ left: "◀", jump: "▲", slide: "▼", right: "▶" } as Record<string, string>)[i]}
            </button>
          ))}
        </div>
      )}

      {card && (state === "question" || state === "feedback") && sim && (
        <div className="overlay">
          <QuestionCard
            question={card.q}
            header={
              card.enc.kind === "guardian"
                ? `Guardian · question ${(card.enc.guardian?.asked ?? 0) + (state === "feedback" ? 0 : 1)} of 5 (need 4)`
                : card.enc.kind === "door"
                  ? `Knowledge door · ${card.q.topicLabel}`
                  : `Checkpoint · ${card.q.topicLabel}`
            }
            allowSkip
            onAnswer={(input): AnswerFeedback | null => sim.submitAnswer(input)}
            onContinue={() => {
              setCard(null);
              sim.continueRun();
              setState(sim.state);
            }}
            onReport={onReport ? () => onReport(card.q.id) : undefined}
          />
        </div>
      )}

      {state === "paused" && (
        <div className="overlay">
          <div className="card" style={{ width: 300, textAlign: "center" }}>
            <h2>Paused</h2>
            <button
              className="btn primary block"
              onClick={() => {
                sim?.resume();
                setState(sim?.state ?? "running");
              }}
            >
              Resume
            </button>
            <button className="btn ghost block" style={{ marginTop: 8 }} onClick={finish}>
              End run
            </button>
          </div>
        </div>
      )}

      {state === "crashed" && (
        <div className="overlay">
          <div className="card" style={{ width: 300, textAlign: "center" }}>
            <h2>Crashed!</h2>
            <p className="muted">{hud.distance} m · ✒ {hud.quills}</p>
            {canRevive && (
              <button
                className="btn teal block"
                onClick={() => {
                  sim?.revive();
                  setCanRevive(false);
                  setState(sim?.state ?? "running");
                }}
              >
                Revive (100 ✒)
              </button>
            )}
            <button className="btn primary block" style={{ marginTop: 8 }} onClick={finish}>
              See results
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
