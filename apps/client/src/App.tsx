import { Suspense, lazy, useEffect, useState } from "react";
import { store, useStore } from "./lib/store";
import { audio } from "./lib/audio";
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

export type Tab = "home" | "play" | "reviewers" | "progress" | "profile";
export type Route =
  | { name: "tab"; tab: Tab }
  | { name: "run"; reviewerId: string | null; mode?: "city" | "temple"; use?: { headStart: boolean; scoreBooster: boolean } }
  | { name: "practice"; reviewerId: string | null; mode: PracticeMode; topicIds?: string[] }
  | { name: "mock"; reviewerId: string; blueprint: "professional" | "subprofessional" | "custom" }
  | { name: "reviewer"; id: string }
  | { name: "question"; id: string; back: Route }
  | { name: "import"; reviewerId: string }
  | { name: "plan"; reviewerId: string }
  | { name: "assistant"; reviewerId: string }
  | { name: "shop" };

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

  useEffect(() => {
    // audio may only start after a user gesture; button presses also get a soft click
    const unlock = () => audio.unlock();
    const click = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest("button, .choice, [role=tab]")) audio.sfx("click", { volume: 0.45, vary: 0.05 });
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
  // the menu has its own calm theme; game modes set theirs in the run
  useEffect(() => {
    if (route.name !== "run") audio.setMusic("menu");
  }, [route.name]);

  useEffect(() => {
    store.init().catch((e: unknown) => setError(String(e)));
    // screenshot/e2e tooling can reach the store (off unless this flag is set)
    if (localStorage.getItem("e2e-hooks") === "1") (window as unknown as { __store?: typeof store }).__store = store;
  }, []);

  if (error) return <div className="screen"><h1>Couldn't open local storage</h1><p>{error}</p></div>;
  if (!ready) return <div className="screen"><p className="muted">Loading…</p></div>;

  const nav: Nav = (r) => {
    setRoute(r);
    window.scrollTo(0, 0);
  };
  const home = () => nav({ name: "tab", tab: "home" });

  const loading = <div className="screen"><p className="muted">Loading…</p></div>;
  switch (route.name) {
    case "run":
      return <Suspense fallback={loading}><RunFlow reviewerId={route.reviewerId} nav={nav} use={route.use} mode={route.mode ?? "city"} /></Suspense>;
    case "practice":
      return <Practice reviewerId={route.reviewerId} mode={route.mode} topicIds={route.topicIds} onExit={() => nav({ name: "tab", tab: "play" })} nav={nav} />;
    case "mock":
      return <Suspense fallback={loading}><MockExam reviewerId={route.reviewerId} blueprint={route.blueprint} onExit={() => nav({ name: "tab", tab: "play" })} /></Suspense>;
  }

  const activeTab: Tab = route.name === "tab" ? route.tab : route.name === "reviewer" || route.name === "question" || route.name === "import" || route.name === "plan" || route.name === "assistant" ? "reviewers" : route.name === "shop" ? "profile" : "home";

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
      {route.name === "shop" && <Shop onBack={() => nav({ name: "tab", tab: "profile" })} />}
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
