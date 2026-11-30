import { Suspense, lazy, useEffect, useState } from "react";
import { store, useStore } from "./lib/store";
import { audio } from "./lib/audio";
import { Splash } from "./components/Splash";
import { preloadLobby } from "./screens/Home";
import { GameIcon, type IconName } from "./components/GameIcon";
import { Home } from "./screens/Home";
import { Play } from "./screens/Play";
import { Reviewers } from "./screens/Reviewers";
import { ReviewerDetail } from "./screens/ReviewerDetail";
import { Progress } from "./screens/Progress";
import { Profile } from "./screens/Profile";
const RunFlow = lazy(() => import("./screens/RunFlow").then((m) => ({ default: m.RunFlow })));
import { Practice, type PracticeMode } from "./screens/Practice";
const QuestionEditor = lazy(() => import("./screens/QuestionEditor").then((m) => ({ default: m.QuestionEditor })));
const ImportFlow = lazy(() => import("./screens/ImportFlow").then((m) => ({ default: m.ImportFlow })));
const MockExam = lazy(() => import("./screens/MockExam").then((m) => ({ default: m.MockExam })));
const StudyPlanScreen = lazy(() => import("./screens/StudyPlan").then((m) => ({ default: m.StudyPlanScreen })));
const Assistant = lazy(() => import("./screens/Assistant").then((m) => ({ default: m.Assistant })));
const Shop = lazy(() => import("./screens/Shop").then((m) => ({ default: m.Shop })));
const Achievements = lazy(() => import("./screens/Achievements").then((m) => ({ default: m.Achievements })));

export type Tab = "home" | "play" | "reviewers" | "progress" | "profile";
export type Route =
  | { name: "tab"; tab: Tab }
  | { name: "run"; reviewerId: string | null; mode?: "city" | "temple"; pace?: "easy" | "normal" | "hard"; use?: { headStart: boolean; scoreBooster: boolean } }
  | { name: "practice"; reviewerId: string | null; mode: PracticeMode; topicIds?: string[] }
  | { name: "mock"; reviewerId: string; blueprint: "professional" | "subprofessional" | "custom" }
  | { name: "reviewer"; id: string }
  | { name: "question"; id: string; back: Route }
  | { name: "import"; reviewerId: string }
  | { name: "plan"; reviewerId: string }
  | { name: "assistant"; reviewerId: string }
  | { name: "shop" }
  | { name: "achievements" };

export type Nav = (r: Route) => void;

const TAB_ICON: Record<Tab, IconName> = { home: "home", reviewers: "book", play: "play", progress: "chart", profile: "profile" };
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "⌂" },
  { id: "reviewers", label: "Reviewers", icon: "▤" },
  { id: "play", label: "Play", icon: "▶" },
  { id: "progress", label: "Progress", icon: "◔" },
  { id: "profile", label: "Profile", icon: "☺" },
];

export function App() {
  const ready = useStore((s) => s.ready);
  const [route, setRoute] = useState<Route>({ name: "tab", tab: "home" });
  const [error, setError] = useState<string | null>(null);
  // the branded loading screen stays up while storage, fonts and the lobby world load
  const [booted, setBooted] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const started = performance.now();
    const cap = new Promise((r) => setTimeout(r, 2500)); // never hold the player on the splash for long
    void Promise.race([cap, Promise.all([document.fonts?.ready, preloadLobby()].map((p) => Promise.resolve(p).catch(() => null)))]).then(() => {
      const wait = Math.max(0, 900 - (performance.now() - started)); // long enough to read, never padded beyond that
      setTimeout(() => live && setBooted(true), wait);
    });
    return () => {
      live = false;
    };
  }, [ready]);

  useEffect(() => {
    // audio may only start after a user gesture; button presses also get a soft click
    const unlock = () => audio.unlock();
    const click = (e: PointerEvent) => {
      // a button can name its own sound (data-sfx): pause opens, resume closes, a mode is selected...
      const el = (e.target as HTMLElement | null)?.closest<HTMLElement>("button, .choice, [role=tab]");
      if (el) audio.sfx(el.dataset.sfx ?? "click", { volume: el.dataset.sfx ? 0.5 : 0.45, vary: 0.05 });
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("pointerdown", click);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("pointerdown", click);
    };
  }, []);
  // each screen gets its own themed look within the shared design language (theme.css)
  useEffect(() => {
    document.body.dataset.screen = route.name === "tab" ? route.tab : route.name;
  }, [route]);
  // the menu has its own calm theme; game modes set theirs in the run
  useEffect(() => {
    if (route.name !== "run") audio.setMusic("menu");
  }, [route.name]);

  useEffect(() => {
    // try to start audio straight away (the Android app allows it; browsers wait for a tap)
    audio.unlock();
    store.init().catch((e: unknown) => setError(String(e)));
    // screenshot/e2e tooling can reach the store (off unless this flag is set)
    if (localStorage.getItem("e2e-hooks") === "1") (window as unknown as { __store?: typeof store }).__store = store;
  }, []);

  if (error) return <div className="screen"><h1>Couldn't open local storage</h1><p>{error}</p></div>;
  if (!ready || !booted) return <Splash progress={ready ? 0.85 : 0.4} />;

  const nav: Nav = (r) => {
    setRoute(r);
    window.scrollTo(0, 0);
  };
  const home = () => nav({ name: "tab", tab: "home" });

  const loading = <div className="screen"><p className="muted">Loading…</p></div>;
  switch (route.name) {
    // game sheets fill the screen, with their own tabs and close button
    case "shop":
      return <Suspense fallback={loading}><Shop onBack={() => nav({ name: "tab", tab: "profile" })} /></Suspense>;
    case "achievements":
      return <Suspense fallback={loading}><Achievements onBack={() => nav({ name: "tab", tab: "profile" })} onShop={() => nav({ name: "shop" })} /></Suspense>;
    case "run":
      return <Suspense fallback={loading}><RunFlow reviewerId={route.reviewerId} nav={nav} use={route.use} mode={route.mode ?? "city"} pace={route.pace ?? "normal"} /></Suspense>;
    case "practice":
      return <Practice reviewerId={route.reviewerId} mode={route.mode} topicIds={route.topicIds} onExit={() => nav({ name: "tab", tab: "play" })} nav={nav} />;
    case "mock":
      return <Suspense fallback={loading}><MockExam reviewerId={route.reviewerId} blueprint={route.blueprint} onExit={() => nav({ name: "tab", tab: "play" })} /></Suspense>;
  }

  const activeTab: Tab = route.name === "tab" ? route.tab : route.name === "reviewer" || route.name === "question" || route.name === "import" || route.name === "plan" || route.name === "assistant" ? "reviewers" : "home";

  return (
    <div className="app">
      <Suspense fallback={loading}>
      {route.name === "tab" && route.tab === "home" && <Home nav={nav} />}
      {route.name === "tab" && route.tab === "play" && <Play nav={nav} />}
      {route.name === "tab" && route.tab === "reviewers" && <Reviewers nav={nav} />}
      {route.name === "tab" && route.tab === "progress" && <Progress nav={nav} />}
      {route.name === "tab" && route.tab === "profile" && <Profile nav={nav} />}
      {route.name === "reviewer" && <ReviewerDetail id={route.id} nav={nav} />}
      {route.name === "question" && <QuestionEditor id={route.id} onBack={() => nav(route.back)} />}
      {route.name === "import" && <ImportFlow reviewerId={route.reviewerId} nav={nav} />}
      {route.name === "plan" && <StudyPlanScreen reviewerId={route.reviewerId} nav={nav} />}
      {route.name === "assistant" && <Assistant reviewerId={route.reviewerId} nav={nav} />}
      </Suspense>
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} className={`${t.id === "play" ? "play" : ""} ${activeTab === t.id ? "active" : ""}`} onClick={() => (t.id === "home" ? home() : nav({ name: "tab", tab: t.id }))} aria-current={activeTab === t.id ? "page" : undefined}>
            <span className="icon" aria-hidden><GameIcon name={TAB_ICON[t.id]} size={t.id === "play" ? 46 : 36} /></span>
            <span className="label">{t.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
