import { useEffect, useRef, useState } from "react";
import { AssetLibrary, LobbyView, characterPortrait } from "@app/game";
import { errorNotebook } from "@app/learning";
import type { Nav } from "../App";
import { APP_DISPLAY_NAME } from "../config";
import { characterModel, cosmeticsFor } from "../lib/catalog";
import { level, pct, useAnalytics } from "../lib/derived";
import { store, useStore } from "../lib/store";
import { audio } from "../lib/audio";
import { GameIcon } from "../components/GameIcon";

type Mode = "city" | "temple";
const MODE_NAME: Record<Mode, string> = { city: "Neon City Run", temple: "The Lost Relic" };
const modelUrl = (model: string) => `${import.meta.env.BASE_URL}assets/characters/${model}.glb`;

/** Starts loading the lobby world during the splash so the home screen appears complete. */
export function preloadLobby(): Promise<unknown> {
  return lobbyAssets(characterModel(store.state.profile.equipped));
}

// the lobby world is loaded once per character and kept while the app runs
let lobbyLib: { model: string; lib: Promise<AssetLibrary> } | null = null;
function lobbyAssets(model: string): Promise<AssetLibrary> {
  if (lobbyLib?.model !== model) lobbyLib = { model, lib: AssetLibrary.load(`${import.meta.env.BASE_URL}assets`, [model], undefined, ["env", "props", "lobby"]) };
  return lobbyLib.lib;
}

/** The 3D rooftop hideout with the character doing their thing. */
function Lobby({ model, board, quality, onTapEmpty }: { model: string; board: string | null; quality: "low" | "medium" | "high"; onTapEmpty: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const view = useRef<LobbyView | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void lobbyAssets(model)
      .then((lib) => {
        if (!live || !ref.current) return;
        view.current = new LobbyView(ref.current, lib, model, board, quality);
        setReady(true);
      })
      .catch(() => setReady(false));
    return () => {
      live = false;
      view.current?.dispose();
      view.current = null;
    };
  }, [model, board, quality]);
  return (
    <canvas
      ref={ref}
      className={`lobby-canvas ${ready ? "ready" : ""}`}
      aria-label="Your character's rooftop hideout"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const nx = (e.clientX - r.left) / r.width;
        const ny = (e.clientY - r.top) / r.height;
        if (view.current?.hitTest(nx, ny)) {
          view.current.poke();
          audio.sfx("board", { volume: 0.35, rate: 1.3 });
        } else onTapEmpty();
      }}
    />
  );
}

export function Home({ nav }: { nav: Nav }) {
  const profile = useStore((s) => s.profile);
  const settings = useStore((s) => s.settings);
  const reviewers = useStore((s) => s.reviewers);
  useStore((s) => s.events);
  const a = useAnalytics(null);
  const last = profile.lastReviewerId ? store.reviewer(profile.lastReviewerId) : reviewers[0];
  const goal = settings.dailyGoal;
  const lv = level(profile.xp);
  const weak = a.topics.filter((t) => t.mastery !== null && t.mastery < 0.8).sort((x, y) => (x.mastery ?? 0) - (y.mastery ?? 0)).slice(0, 3);
  const mistakes = errorNotebook(store.questionsOf(last?.id ?? null), store.eventsOf(last?.id ?? null)).length;
  const model = characterModel(profile.equipped);
  const board = cosmeticsFor(profile.equipped).board;
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem("last-mode") as Mode) ?? "city");
  const [portrait, setPortrait] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void characterPortrait(modelUrl(model)).then((u) => live && setPortrait(u));
    return () => {
      live = false;
    };
  }, [model]);
  const toggleMode = () => {
    const m: Mode = mode === "city" ? "temple" : "city";
    setMode(m);
    localStorage.setItem("last-mode", m);
  };
  // START (or tapping the scene) opens the mode picker; a run only starts from there
  const [picking, setPicking] = useState(false);
  // browsers only allow audio after a tap: say so clearly instead of seeming silent
  const [soundOn, setSoundOn] = useState(() => audio.running);
  useEffect(() => {
    if (soundOn) return;
    const id = setInterval(() => audio.running && setSoundOn(true), 400);
    return () => clearInterval(id);
  }, [soundOn]);
  const play = () => setPicking(true);
  const start = (m: Mode) => {
    setMode(m);
    localStorage.setItem("last-mode", m);
    nav({ name: "run", reviewerId: last?.id ?? null, mode: m });
  };
  const goalDone = Math.min(a.answeredToday, goal);

  return (
    <div className="screen home">
      <section className="lobby">
        <Lobby model={model} board={board ?? null} quality={settings.quality} onTapEmpty={play} />
        <div className="lobby-hud">
          <div className="topbar">
            <button className="who" onClick={() => nav({ name: "tab", tab: "profile" })} aria-label={`Profile, level ${lv.lvl}`}>
              <span className="who-portrait">{portrait ? <img src={portrait} alt="" /> : <GameIcon name="profile" size={34} />}</span>
              <span className="who-text">
                <span className="who-name">Runner</span>
                <span className="who-lv">Lv {lv.lvl}<span className="who-xp"><span style={{ width: `${Math.round(lv.progress * 100)}%` }} /></span></span>
              </span>
            </button>
            <div className="pills">
              <span className="res"><GameIcon name="flame" size={26} />{a.stats.streakDays}</span>
              <span className="res"><GameIcon name="board" size={26} />{profile.consumables.boardRides}</span>
              <button className="res" onClick={() => nav({ name: "shop" })} aria-label={`Coins ${profile.quills}, open shop`}>
                <GameIcon name="coin" size={26} />{profile.quills.toLocaleString()}<span className="plus">+</span>
              </button>
            </div>
          </div>

          <button className={`goalbar ${goalDone >= goal ? "done" : ""}`} onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "practice" })} aria-label={`Daily goal ${goalDone} of ${goal}`}>
            <span className="goal-badge">{Math.min(9, Math.floor(goalDone / Math.max(1, goal / 5)))}</span>
            <span className="goal-track">
              <span className="goal-fill" style={{ width: `${Math.min(100, (goalDone / goal) * 100)}%` }} />
              <span className="goal-text">Daily goal {goalDone}/{goal}</span>
            </span>
            <span className="goal-chest"><GameIcon name="chest" size={34} /></span>
          </button>

          <div className="chapter">
            <button className="chev" onClick={toggleMode} aria-label="Previous game mode"><GameIcon name="arrow-left" size={30} /></button>
            <div className="chapter-text">
              <div className="chapter-title">{MODE_NAME[mode]}</div>
              <div className="chapter-sub">Best run: <b>{profile.bestDistance.toLocaleString()} m</b></div>
            </div>
            <button className="chev" onClick={toggleMode} aria-label="Next game mode"><GameIcon name="arrow-right" size={30} /></button>
          </div>

          <div className="rail left">
            <button className="rail-btn" onClick={() => nav({ name: "tab", tab: "reviewers" })}><GameIcon name="book" /><span>Study sets</span></button>
            <button className="rail-btn" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "notebook" })} disabled={!mistakes}>
              <GameIcon name="scroll" /><span>Mistakes</span>{mistakes > 0 && <i className="badge">{mistakes > 99 ? "99+" : mistakes}</i>}
            </button>
            <button className="rail-btn" onClick={() => nav({ name: "tab", tab: "progress" })}><GameIcon name="chart" /><span>Stats</span></button>
          </div>
          <div className="rail right">
            <button className="rail-btn" onClick={() => nav({ name: "shop" })}><GameIcon name="shop" /><span>Shop</span></button>
            <button className="rail-btn" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "practice" })}>
              <GameIcon name="target" /><span>Practice</span>{a.stats.dueToday > 0 && <i className="badge">{a.stats.dueToday > 99 ? "99+" : a.stats.dueToday}</i>}
            </button>
            <button className="rail-btn" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "flashcards" })}><GameIcon name="cards" /><span>Cards</span></button>
            {last && <button className="rail-btn" onClick={() => nav({ name: "plan", reviewerId: last.id })}><GameIcon name="map" /><span>Plan</span></button>}
          </div>

          {!soundOn && (
            <button className="sound-chip" onClick={() => { audio.unlock(); setSoundOn(true); }}>
              🔊 Tap for sound
            </button>
          )}
          <div className="hud-bottom">
            <button className="start-btn" onClick={play}>
              <span className="start-label">START</span>
              <span className="start-sub"><span className={`dot ${mode}`} />{MODE_NAME[mode]}</span>
            </button>
          </div>
        </div>
      </section>

      {picking && <ModePicker current={mode} best={profile.bestDistance} onPick={start} onClose={() => setPicking(false)} />}

      <div className="home-below">
        <div className="card">
          <div className="row spread">
            <strong>{a.stats.dueToday} reviews due today</strong>
            <span className="muted small">{a.stats.dueNext7} more this week</span>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary grow" onClick={play}>▶ Play</button>
            <button className="btn teal" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "practice" })}>Practice</button>
          </div>
        </div>

        <h2>Recent performance</h2>
        <div className="card row spread">
          <Stat label="Mastery" value={pct(a.overall)} />
          <Stat label="Accuracy 7d" value={pct(a.stats.accuracy7d)} />
          <Stat label="Answered" value={String(a.stats.answered)} />
          <Stat label="Best run" value={`${profile.bestDistance} m`} />
        </div>

        {weak.length > 0 && (
          <>
            <h2>Suggested: weak topics</h2>
            {weak.map((t) => (
              <button key={t.topicId} className="card row spread" style={{ width: "100%", border: 0, textAlign: "left" }} onClick={() => nav({ name: "practice", reviewerId: null, mode: "practice", topicIds: [t.topicId] })}>
                <span>{t.label}</span>
                <span className="chip warn">{pct(t.mastery)}</span>
              </button>
            ))}
          </>
        )}

        <h2>Your reviewers</h2>
        {reviewers.slice(0, 4).map((r) => (
          <button key={r.id} className="card" style={{ width: "100%", border: 0, textAlign: "left" }} onClick={() => nav({ name: "reviewer", id: r.id })}>
            <strong>{r.title}</strong>
            <div className="muted small">{store.activePool(r.id).length} active questions</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontWeight: 800, fontSize: "1.2em" }}>{value}</div>
      <div className="muted small">{label}</div>
    </div>
  );
}

const MODES: { id: Mode; title: string; area: string; blurb: string; emblem: string }[] = [
  { id: "city", title: "Neon City Run", area: "Neon Market · Rail Yards · Rooftop Line", blurb: "A street runner with the security patrol on your tail. Dodge trains, vault barriers and slide under roadworks through the neon rail district.", emblem: "🌃" },
  { id: "temple", title: "The Lost Relic", area: "Jungle Causeway · Relic Halls · Cliffside Falls", blurb: "You took the relic and its stone guardian woke. Turn at the corners or fall, and don't stumble twice.", emblem: "🗿" },
];

/** Choose the game mode before a run starts. */
function ModePicker({ current, best, onPick, onClose }: { current: Mode; best: number; onPick: (m: Mode) => void; onClose: () => void }) {
  return (
    <div className="mode-sheet" role="dialog" aria-modal="true" aria-label="Choose a game mode" onClick={onClose}>
      <div className="mode-sheet-inner" onClick={(e) => e.stopPropagation()}>
        <div className="mode-sheet-head">
          <span>Choose your run</span>
          <button className="mode-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {MODES.map((m) => (
          <button key={m.id} data-sfx="select" className={`mode-pick ${m.id} ${m.id === current ? "last" : ""}`} onClick={() => onPick(m.id)} aria-label={`Play ${m.title}`}>
            <span className="mode-pick-emblem">{m.emblem}</span>
            <span className="mode-pick-body">
              <span className="mode-pick-title">{m.title}</span>
              <span className="mode-pick-area">{m.area}</span>
              <span className="mode-pick-blurb">{m.blurb}</span>
            </span>
            <span className="mode-pick-go">PLAY</span>
            {m.id === current && <span className="mode-pick-tag">Last played</span>}
          </button>
        ))}
        <div className="mode-sheet-foot">Best run: <b>{best.toLocaleString()} m</b></div>
      </div>
    </div>
  );
}
