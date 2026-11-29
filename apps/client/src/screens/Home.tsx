import { useEffect, useRef, useState } from "react";
import { AssetLibrary, LobbyView, characterPortrait } from "@app/game";
import { errorNotebook } from "@app/learning";
import type { Nav } from "../App";
import { APP_DISPLAY_NAME } from "../config";
import { characterModel, cosmeticsFor } from "../lib/catalog";
import { level, pct, useAnalytics } from "../lib/derived";
import { store, useStore } from "../lib/store";
import { audio } from "../lib/audio";

type Mode = "city" | "temple";
const MODE_NAME: Record<Mode, string> = { city: "Sky Town Dash", temple: "Ruins Run" };
const modelUrl = (model: string) => `${import.meta.env.BASE_URL}assets/characters/${model}.glb`;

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
  const play = () => nav({ name: "run", reviewerId: last?.id ?? null, mode });
  const goalDone = Math.min(a.answeredToday, goal);

  return (
    <div className="screen home">
      <section className="lobby">
        <Lobby model={model} board={board ?? null} quality={settings.quality} onTapEmpty={play} />
        <div className="lobby-hud">
          <div className="hud-top">
            <div className="hud-card profile-card">
              <div className="avatar">{portrait ? <img src={portrait} alt="" /> : null}<span className="lv">{lv.lvl}</span></div>
              <div>
                <div className="hud-label">Best run</div>
                <div className="hud-value">{profile.bestDistance.toLocaleString()} m</div>
                <div className="xp"><span style={{ width: `${Math.round(lv.progress * 100)}%` }} /></div>
              </div>
            </div>
            <button className={`hud-card goal-card ${goalDone >= goal ? "done" : ""}`} onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "practice" })}>
              <div className="hud-label">Daily goal</div>
              <div className="hud-value">{goalDone}/{goal}</div>
              <div className="streak">🔥 {a.stats.streakDays}</div>
            </button>
          </div>
          <div className="hud-logo" aria-hidden="true">{APP_DISPLAY_NAME}</div>
          <div className="hud-side left">
            <button className="hud-round" onClick={() => nav({ name: "tab", tab: "reviewers" })} aria-label="Study sets">📚</button>
            <button className="hud-round" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "notebook" })} aria-label={`Mistakes (${mistakes})`} disabled={!mistakes}>
              📝{mistakes > 0 && <span className="badge">{mistakes > 99 ? "99+" : mistakes}</span>}
            </button>
            <button className="hud-round" onClick={() => nav({ name: "tab", tab: "progress" })} aria-label="Stats">📈</button>
          </div>
          <div className="hud-side right">
            <button className="hud-round" onClick={() => nav({ name: "shop" })} aria-label="Shop">🛍️<span className="coin-tag">{profile.quills}</span></button>
            <button className="hud-round" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "practice" })} aria-label="Practice">
              🎯{a.stats.dueToday > 0 && <span className="badge">{a.stats.dueToday > 99 ? "99+" : a.stats.dueToday}</span>}
            </button>
            <button className="hud-round" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "flashcards" })} aria-label="Flashcards">🃏</button>
          </div>
          <div className="hud-bottom">
            <button className="mode-chip" onClick={toggleMode} aria-label={`Game mode: ${MODE_NAME[mode]}. Tap to switch.`}>
              <span className={`dot ${mode}`} />{MODE_NAME[mode]} ⇄
            </button>
            <button className="tap-to-play" onClick={play}>Tap to play</button>
          </div>
        </div>
      </section>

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
