import { useEffect, useRef, useState } from "react";
import type { AnswerFeedback, GameQuestion, QuestionProvider, RunResult } from "@app/contracts";
import { AssetLibrary, FrameStats, GameView, RunSimulation, WorldView, attachInput, type Cosmetics, type Encounter, type Intent, type Loadout, type Quality } from "@app/game";
import { QuestionCard } from "../components/QuestionCard";
import { audio } from "../lib/audio";
import { store } from "../lib/store";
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
  characterModel?: string;
  mode?: "city" | "temple";
  pace?: "easy" | "normal" | "hard";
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
  hearts: number;
  maxHearts: number;
  /** share of each power-up's time left (0 = off) */
  magnetLeft: number;
  doubleLeft: number;
  boost: boolean;
}

type Toast = { text: string; kind: "ok" | "bad" | "info"; id: number };
type IntroStage = "banner" | 3 | 2 | 1 | "go";
const INTRO_BANNER = 1.5; // tile reveal + banner
const COUNT = 0.75; // each of 3, 2, 1
const INTRO_GO = INTRO_BANNER + COUNT * 3;

export function RunScreen({ runId, provider, walletQuills, settings, onFinish, onReport, cosmetics, loadout, characterModel = "male-a", mode = "city", pace = "normal" }: Props) {
  const [assets, setAssets] = useState<AssetLibrary | null | "failed">(() => cachedAssets(characterModel, mode));
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (assets) return;
    let cancelled = false;
    loadAssets(characterModel, mode, (d, t) => !cancelled && setProgress(d / t))
      .then((lib) => !cancelled && setAssets(lib))
      .catch(() => !cancelled && setAssets("failed"));
    return () => {
      cancelled = true;
    };
  }, [assets, characterModel]);
  if (!assets) return <LoadingScreen progress={progress} />;
  return <RunInner {...{ runId, provider, walletQuills, settings, onFinish, onReport, cosmetics, loadout, characterModel, mode, pace }} assets={assets === "failed" ? null : assets} />;
}

function RunInner({ runId, provider, walletQuills, settings, onFinish, onReport, cosmetics, loadout, characterModel, mode = "city", pace = "normal", assets }: Props & { assets: AssetLibrary | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<RunSimulation | null>(null);
  const finished = useRef(false);
  const [hud, setHud] = useState<Hud>({ distance: 0, quills: 0, multiplier: 1, shield: false, magnet: false, double: false, fps: "", board: 0, rides: 0, hearts: 3, maxHearts: 3, magnetLeft: 0, doubleLeft: 0, boost: false });
  // the hearts row shakes when one is lost and pops when one comes back
  const [heartFx, setHeartFx] = useState<{ kind: "lost" | "won"; id: number } | null>(null);
  const [state, setState] = useState<RunSimulation["state"]>("running");
  const [gate, setGate] = useState<Encounter | null>(null);
  // the question panel stays up until its gate is passed; "Hide" tucks it into a letter chip
  const [gateMin, setGateMin] = useState(false);
  const gateRef = useRef<{ z: number; from: number } | null>(null);
  const gateBarRef = useRef<HTMLDivElement | null>(null);
  const gatePanelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => setGateMin(false), [gate]);
  const [card, setCard] = useState<{ q: GameQuestion; enc: Encounter } | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [canRevive, setCanRevive] = useState(false);
  const statsRef = useRef(new FrameStats());
  // pre-run intro: tile reveal + area banner, then 3, 2, 1, GO! (the run is frozen until GO)
  const [intro, setIntro] = useState<IntroStage | null>("banner");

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
      encounterSpacing: provider ? undefined : null,
      quizPace: pace,
      calmMode: settings.calmMode,
      startQuills: walletQuills,
      loadout,
      mode,
    });
    simRef.current = sim;
    // end-to-end tests can reach the running simulation (off unless this flag is set)
    if (localStorage.getItem("e2e-hooks") === "1") (window as unknown as { __sim?: RunSimulation }).__sim = sim;
    const exposeView = localStorage.getItem("e2e-hooks") === "1";
    // the polished world when assets loaded; the simple procedural view as a fallback
    const view = assets && cosmetics ? new WorldView(canvas, sim, assets, settings.quality, cosmetics, characterModel ?? "male-a", mode) : new GameView(canvas, sim, settings.quality, cosmetics);
    if (view instanceof WorldView) view.onTrick = () => audio.sfx("whoosh", { volume: 0.3, vary: 0.08 });
    if (exposeView) (window as unknown as { __view?: unknown }).__view = view;
    const resize = () => view.resize(canvas.clientWidth, canvas.clientHeight);
    resize();
    window.addEventListener("resize", resize);

    // sound design: every action has a matching sound, timed to the simulation events
    // clean, natural-pitch effects; coins rise in pitch through a quick streak (capped), and are
    // throttled so a line of coins never turns into a smear of overlapping sounds
    let coinStreak = 0;
    let lastCoin = 0;
    const sfx = (e: { type: string; correct?: boolean; reason?: string }) => {
      switch (e.type) {
        case "jump": audio.sfx("jump", { volume: 0.5, rate: 1.05, vary: 0.05 }); break;
        case "land": audio.sfx("land", { volume: 0.45, vary: 0.05 }); break;
        case "slide": audio.sfx(Math.random() < 0.5 ? "slide" : "roll", { volume: 0.5, vary: 0.04 }); break;
        case "quill": {
          const now = performance.now();
          coinStreak = now - lastCoin < 450 ? Math.min(coinStreak + 1, 8) : 0;
          if (now - lastCoin > 45) audio.sfx("coin", { volume: 0.3, rate: 1 + coinStreak * 0.04, vary: 0 });
          lastCoin = now;
          break;
        }
        case "powerup": audio.sfx("powerup", { volume: 0.5, vary: 0 }); break;
        case "hit": audio.sfx("crash", { volume: 0.55, rate: 1.15, vary: 0.03 }); break;
        case "boost": audio.sfx("whoosh", { volume: 0.45, rate: 1.1, vary: 0 }); break;
        case "smash": audio.sfx("bump", { volume: 0.5, rate: 1.2, vary: 0.05 }); break;
        case "crash": audio.sfx("crash", { volume: 0.75, vary: 0.03 }); break;
        case "sideswipe": audio.sfx("bump", { volume: 0.6, vary: 0.04 }); break;
        case "gateResolved": audio.sfx(e.correct ? "correct" : "wrong", { volume: 0.6, vary: 0 }); break;
        case "answered": audio.sfx(e.correct ? "correct" : "wrong", { volume: 0.6, vary: 0 }); break;
        case "questionShown": audio.sfx("card", { volume: 0.4, vary: 0 }); break;
        case "boardStart": audio.sfx("board", { volume: 0.55, vary: 0 }); break;
        case "turn": audio.sfx("turn", { volume: 0.55, rate: 1.1, vary: 0.04 }); break;
        case "chaserClose": audio.sfx("warn", { volume: 0.5, vary: 0 }); break;
        case "shieldUsed": audio.sfx("powerup", { volume: 0.35, rate: 1.15, vary: 0 }); break;
        case "stumble":
          // a soft thud and a scuffle, then a little pluck as the runner finds their feet
          audio.sfx("stumble", { volume: 0.6, vary: 0.05 });
          audio.sfx("roll", { volume: 0.3, rate: 1.2, vary: 0.05 });
          setTimeout(() => audio.sfx("recover", { volume: 0.25, vary: 0 }), 900);
          break;
        case "laneChange": audio.sfx("lane", { volume: 0.12, vary: 0.08 }); break;
        case "caught": audio.sfx("crash", { volume: 0.7, rate: 0.9, vary: 0 }); break;
      }
    };
    let stepTimer = 0;
    let musicLevel = -1;
    let stepIndex = 0;
    let ambTimer = 0;
    let healed = false;
    const off = sim.on((e) => {
      sfx(e as { type: string; correct?: boolean });
      switch (e.type) {
        case "gateShown":
          setGate(e.encounter);
          gateRef.current = { z: e.encounter.z, from: e.encounter.z - sim.z };
          break;
        case "gateResolved":
          setGate(null);
          gateRef.current = null;
          showToast(e.correct ? `Correct! ×${sim.multiplier}${healed ? "  +♥" : ""}` : `Answer: ${e.feedback.correctAnswerText}`, e.correct ? "ok" : "bad");
          healed = false;
          break;
        case "questionShown":
          setCard({ q: e.question, enc: e.encounter });
          break;
        case "guardianResult":
          showToast(e.defeated ? `Guardian defeated! ${e.correct}/${e.total}` : `The guardian retreats (${e.correct}/${e.total})`, e.defeated ? "ok" : "info");
          break;
        case "powerup":
          showToast({ magnet: "Magnet!", shield: "Shield!", double: "Double coins!", heart: sim.hearts >= sim.maxHearts ? "Heart! (+15 coins)" : "Heart!" }[e.kind], "info");
          if (e.kind === "heart") setHeartFx({ kind: "won", id: Date.now() });
          break;
        case "hit":
          showToast(e.reason === "caught" ? `Caught! ${e.hearts} ♥ left` : e.reason === "fell" ? `You fell! ${e.hearts} ♥ left` : `Ouch! ${e.hearts} ♥ left`, "bad");
          setHeartFx({ kind: "lost", id: Date.now() });
          break;
        case "boost":
          healed = e.healed;
          if (e.healed) setHeartFx({ kind: "won", id: Date.now() });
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
        case "fell":
          showToast("You fell off the path!", "bad");
          break;
        case "caught":
          showToast(mode === "temple" ? "The guardian caught you!" : "The patrol caught you!", "bad");
          break;
        case "chaserClose":
          showToast(mode === "temple" ? "The guardian is right behind you!" : "Security is right behind you!", "bad");
          break;
      }
      setState(sim.state);
    });

    // nothing moves before GO: input is ignored and the simulation doesn't advance
    let live = false;
    // pausing works at any time, even during the countdown (which then waits)
    const detach = attachInput(canvas, (i: Intent) => live && sim.input(i), () => {
      sim.pause();
      setState(sim.state);
    });
    let introT = 0;
    let stage: IntroStage = "banner";
    const world = view as unknown as { introT?: number };

    let last = performance.now();
    let raf = 0;
    let hudTimer = 0;
    const loop = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      statsRef.current.add(dt * 1000);
      if (!live && sim.state !== "paused") {
        introT += Math.min(dt, 0.05);
        const next: IntroStage = introT < INTRO_BANNER ? "banner" : introT < INTRO_BANNER + COUNT ? 3 : introT < INTRO_BANNER + COUNT * 2 ? 2 : introT < INTRO_GO ? 1 : "go";
        if (next !== stage) {
          stage = next;
          setIntro(next);
          if (next === "go") audio.sfx("go", { volume: 0.8, vary: 0 });
          else if (typeof next === "number") audio.sfx("tick", { volume: 0.7, rate: [1, 1.06, 1.12][3 - next], vary: 0 });
        }
        if (world.introT !== undefined) world.introT = Math.min(1, introT / INTRO_GO);
        if (introT >= INTRO_GO) {
          live = true;
          setTimeout(() => setIntro(null), 650);
        }
      } else if (live) sim.update(dt);
      view.render(dt);
      // the soundtrack builds with the run: mysterious at first, full force after ~1.8 km;
      // it eases back while a question is open so the player can think
      const d = sim.z;
      // the soundtrack escalates with the run: theme → groove → brass and runs → full chase → beyond
      let lvl = !live ? 0 : d < 250 ? 1 : d < 600 ? 2 : d < 1100 ? 3 : d < 2000 ? 4 : 5;
      if (sim.state === "question" || sim.state === "feedback") lvl = Math.min(lvl, 2);
      if (sim.state === "crashed" || sim.state === "over") lvl = 0;
      if (lvl !== musicLevel) {
        musicLevel = lvl;
        audio.setIntensity(lvl);
      }
      // the place's soundscape: underground past a tunnel's portal, else the district (the ruins: jungle)
      ambTimer += dt;
      if (ambTimer > 0.25) {
        ambTimer = 0;
        let scene: "rail" | "chinatown" | "underground" | "yards" | "downtown" | "jungle" | null = null;
        if (live && sim.state !== "over") {
          if (mode === "temple") scene = "jungle";
          else {
            const st = sim.stages.find((x) => x.kind === "tunnel" && sim.z > x.z0 + 18 && sim.z < x.z1 - 18);
            scene = st ? "underground" : sim.districtAt(sim.z);
          }
        }
        audio.ambience(scene);
        audio.ambienceTick();
      }
      // footsteps follow the running speed (stone in the city, grass in the ruins)
      if (live && sim.state === "running" && !sim.jumping && !sim.sliding && !sim.boardActive) {
        stepTimer -= dt;
        if (stepTimer <= 0) {
          stepTimer = 0.36 * Math.sqrt(10 / Math.max(10, sim.speed));
          audio.sfx(`step-${mode === "temple" ? "grass" : "stone"}-${stepIndex++ % 5}`, { volume: 0.16, vary: 0.04 });
        }
      }
      // the gate panel's bar shows how much of the approach is left
      const g = gateRef.current;
      if (g && gateBarRef.current) gateBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, (g.z - sim.z) / g.from))})`;
      // close to the gate the answers are readable on the signs: the panel keeps only the question
      if (g && gatePanelRef.current) gatePanelRef.current.classList.toggle("near", g.z - sim.z < 26);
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
          hearts: sim.hearts,
          maxHearts: sim.maxHearts,
          magnetLeft: sim.magnetT / (loadout?.magnetSec ?? 10),
          doubleLeft: sim.doubleT / (loadout?.doubleSec ?? 10),
          boost: sim.boostT > 0,
        });
        setState(sim.state);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      audio.ambience(null);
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
      {intro !== null && state !== "paused" && <IntroOverlay stage={intro} mode={mode} />}
      <div className="hud">
        <button
          className="pill"
          aria-label="Pause"
          data-sfx="open"
          onClick={() => {
            sim?.pause();
            setState(sim?.state ?? "paused");
          }}
        >
          ❚❚
        </button>
        <div key={heartFx?.id ?? 0} className={`hearts ${heartFx?.kind ?? ""}`} aria-label={`${hud.hearts} of ${hud.maxHearts} hearts`}>
          {Array.from({ length: hud.maxHearts }, (_, i) => (
            <svg key={i} viewBox="0 0 24 22" className={i < hud.hearts ? "full" : "empty"} aria-hidden>
              <path d="M12 21s-8.5-5.2-10.6-10.2C-0.3 6.6 2.4 2 6.6 2c2.4 0 4.1 1.3 5.4 3.1C13.3 3.3 15 2 17.4 2c4.2 0 6.9 4.6 5.2 8.8C20.5 15.8 12 21 12 21z" />
            </svg>
          ))}
        </div>
        <div className="stats">
          <span className="pill"><i className="dist-icon" aria-hidden /> {hud.distance} m</span>
          <span className="pill coins"><i className="coin-icon" aria-hidden /> {hud.quills}{hud.multiplier > 1 && <span key={hud.multiplier} className={`mult m${hud.multiplier}`}>×{hud.multiplier}</span>}</span>
          {loadout?.board && (
            <button className="pill" style={{ border: 0, color: hud.board ? "var(--teal-500)" : undefined }} aria-label="Ride board" disabled={!hud.rides && !hud.board} onClick={() => intent("board")}>
              🛹 {hud.board ? `${hud.board}s` : `×${hud.rides}`}
            </button>
          )}
          {(hud.shield || hud.magnet || hud.double || hud.boost) && (
            <div className="powers">
              {hud.boost && <span className="power-chip boost" aria-label="Dash"><PowerIcon kind="boost" /></span>}
              {hud.shield && <span className="power-chip shield" aria-label="Shield"><PowerIcon kind="shield" /></span>}
              {hud.magnet && <span className="power-chip magnet" aria-label="Magnet" style={{ ["--left" as string]: hud.magnetLeft }}><PowerIcon kind="magnet" /><i /></span>}
              {hud.double && <span className="power-chip double" aria-label="Double coins" style={{ ["--left" as string]: hud.doubleLeft }}><PowerIcon kind="double" /><i /></span>}
            </div>
          )}
        </div>
      </div>

      {gate?.question && state === "running" && (
        gateMin ? (
          // minimised: the letters stay visible; tap to read the question again
          <button className="gate-chip" data-sfx="maximize" onClick={() => setGateMin(false)} aria-label="Show the question again">
            <span className="gate-chip-q">?</span>
            {gate.choicesByLane.map((c, lane) => (c ? <span key={lane} className="gate-chip-letter">{String.fromCharCode(65 + lane)}</span> : null))}
            <span className="gate-chip-hint">tap to read</span>
          </button>
        ) : (
          <div ref={gatePanelRef} className="banner gate-panel" aria-live="assertive">
            <div className="gate-head">
              <span className="topic">{gate.question.topicLabel} · run into your answer</span>
              <button className="gate-ok" data-sfx="minimize" onClick={() => setGateMin(true)} aria-label="Hide the question">Hide ▴</button>
            </div>
            <div className="gate-q"><RichText text={gate.question.prompt} /></div>
            <div className="gate-time" aria-hidden><div ref={gateBarRef} /></div>
            <div className="gate-choices">
              {gate.choicesByLane.map((c, lane) =>
                c ? (
                  <div key={lane} className="gate-choice">
                    <span className="gate-letter">{String.fromCharCode(65 + lane)}</span>
                    <span className="gate-text"><RichText text={c.text} /></span>
                  </div>
                ) : null,
              )}
            </div>
          </div>
        )
      )}
      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
      {settings.showFps && <div className="fps">{hud.fps}</div>}

      {settings.onScreenButtons && state === "running" && (
        <div className="run-controls" style={{ position: "absolute", bottom: 16, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 10 }}>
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
          <div className="card crash-card" style={{ width: 300, textAlign: "center" }}>
            <h2>Paused</h2>
            <button
              className="btn primary block"
              data-sfx="close"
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
          <div className="card crash-card" style={{ width: 300, textAlign: "center" }}>
            <h2>{hud.hearts <= 0 && hud.maxHearts > 1 ? "Out of hearts!" : "Crashed!"}</h2>
            <p className="muted">{hud.distance} m · 🪙 {hud.quills}</p>
            {canRevive && (
              <button
                className="btn teal block"
                onClick={() => {
                  sim?.revive();
                  setCanRevive(false);
                  setState(sim?.state ?? "running");
                }}
              >
                Revive with 2 ♥ (100 🪙)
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

// ---------- asset loading (shared across runs) ----------

const assetCache = new Map<string, AssetLibrary>();
let pending: Promise<AssetLibrary> | null = null;

function cachedAssets(model: string, mode: "city" | "temple"): AssetLibrary | null {
  return assetCache.get(`${model}:${mode}`) ?? null;
}

/** Each mode loads only its own kits: the town needs the castle and harbour, the ruins need the jungle. */
async function loadAssets(model: string, mode: "city" | "temple", onProgress: (done: number, total: number) => void): Promise<AssetLibrary> {
  const key = `${model}:${mode}`;
  if (assetCache.has(key)) return assetCache.get(key)!;
  pending ??= AssetLibrary.load(`${import.meta.env.BASE_URL}assets`, mode === "temple" ? [model, "knight"] : [model, "worker"], onProgress, mode === "temple" ? ["env", "props", "temple"] : ["env", "props", "castle", "harbor"]);
  const lib = await pending;
  pending = null;
  assetCache.clear(); // keep one world in memory
  assetCache.set(key, lib);
  return lib;
}

/** The start sequence: a tile reveal with the area banner, then 3, 2, 1, GO! */
function IntroOverlay({ stage, mode }: { stage: IntroStage; mode: "city" | "temple" }) {
  const best = store.state.profile.bestDistance;
  const cols = 7;
  const rows = 14;
  const [tiles] = useState(() => Array.from({ length: cols * rows }, (_, i) => i));
  return (
    <div className="intro" aria-live="assertive">
      <div className="intro-tiles" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }} aria-hidden="true">
        {tiles.map((i) => {
          const r = Math.floor(i / cols);
          const c = i % cols;
          // dissolve diagonally from the top-left, with a little randomness, like a page of tiles flipping away
          const delay = (r + c) * 0.045 + ((i * 37) % 7) * 0.02;
          return <span key={i} style={{ animationDelay: `${delay}s` }} />;
        })}
      </div>
      {stage === "banner" && (
        <div className="intro-banner">
          <div className={`intro-emblem ${mode}`}>{mode === "temple" ? "🗿" : "🌃"}</div>
          <div className="intro-title">{mode === "temple" ? "The Lost Relic" : "Neon City Run"}</div>
          <div className="intro-sub">{mode === "temple" ? "The guardian has woken. Run!" : "Security is on your tail. Run!"}</div>
          <div className="intro-goal">{best > 0 ? <>Beat your best: <b>{best.toLocaleString()} m</b></> : <>Run as far as you can!</>}</div>
        </div>
      )}
      {stage !== "banner" && (
        <div key={String(stage)} className={`intro-count ${stage === "go" ? "go" : ""}`}>
          {stage === "go" ? "GO!" : stage}
        </div>
      )}
    </div>
  );
}

const TIPS = [
  "Run through the sign with the right answer.",
  "A crash costs a heart. Every right answer wins one back.",
  "Right answers raise your coin multiplier and give you a dash that smashes small obstacles.",
  "Pick Hard on the Play screen for quick-fire questions every few seconds.",
  "Math questions pause the run, so take your time.",
  "Double-tap to ride your board: it saves you from one crash.",
  "Wrong answers never end your run. Read the explanation!",
  "Mistakes come back later so you can get them right.",
];

/** HUD icons for the active power-ups (drawn to match the pickups in the world) */
function PowerIcon({ kind }: { kind: "magnet" | "shield" | "double" | "boost" }) {
  if (kind === "magnet")
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M5 3h4v9a3 3 0 0 0 6 0V3h4v9a7 7 0 0 1-14 0z" fill="#e8352b" />
        <path d="M5 3h4v3H5zM15 3h4v3h-4z" fill="#e9eef5" />
      </svg>
    );
  if (kind === "shield")
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M12 2l8 3c0 8-3 13-8 17C7 18 4 13 4 5z" fill="#ffc93a" />
        <path d="M12 4.3l6 2.2c-.2 6.3-2.6 10.4-6 13.3-3.4-2.9-5.8-7-6-13.3z" fill="#22c7b2" />
        <path d="M12 8l1.2 2.5 2.7.3-2 1.8.6 2.7L12 14l-2.5 1.3.6-2.7-2-1.8 2.7-.3z" fill="#fff" />
      </svg>
    );
  if (kind === "double")
    return (
      <svg viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="10" fill="#ffc93a" stroke="#b97400" strokeWidth="1.5" />
        <text x="12" y="16.3" textAnchor="middle" fontSize="11" fontWeight="900" fill="#8a4b00">×2</text>
      </svg>
    );
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M13 2L4 14h6l-1 8 9-12h-6z" fill="#8ff0ff" />
    </svg>
  );
}

function LoadingScreen({ progress }: { progress: number }) {
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  return (
    <div className="run loading-screen">
      <div className="loading-inner">
        <div className="loading-logo">Study Runner</div>
        <div className="loading-bar" aria-label="Loading">
          <span style={{ width: `${Math.max(8, progress * 100)}%` }} />
        </div>
        <p className="loading-tip">{tip}</p>
      </div>
    </div>
  );
}
