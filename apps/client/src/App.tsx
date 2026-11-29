import { useEffect, useState } from "react";
import { store, useStore } from "./lib/store";
import { Home } from "./screens/Home";
import { Play } from "./screens/Play";
import { Reviewers } from "./screens/Reviewers";
import { ReviewerDetail } from "./screens/ReviewerDetail";
import { Progress } from "./screens/Progress";
import { Profile } from "./screens/Profile";
import { RunFlow } from "./screens/RunFlow";
import { Practice, type PracticeMode } from "./screens/Practice";
import { QuestionEditor } from "./screens/QuestionEditor";
import { ImportFlow } from "./screens/ImportFlow";
import { MockExam } from "./screens/MockExam";
import { StudyPlanScreen } from "./screens/StudyPlan";
import { Assistant } from "./screens/Assistant";
import { Shop } from "./screens/Shop";

export type Tab = "home" | "play" | "reviewers" | "progress" | "profile";
export type Route =
  | { name: "tab"; tab: Tab }
  | { name: "run"; reviewerId: string | null }
  | { name: "practice"; reviewerId: string | null; mode: PracticeMode; topicIds?: string[] }
  | { name: "mock"; reviewerId: string; blueprint: "professional" | "subprofessional" | "custom" }
  | { name: "reviewer"; id: string }
  | { name: "question"; id: string; back: Route }
  | { name: "import"; reviewerId: string }
  | { name: "plan"; reviewerId: string }
  | { name: "assistant"; reviewerId: string }
  | { name: "shop" };

export type Nav = (r: Route) => void;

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
    store.init().catch((e: unknown) => setError(String(e)));
  }, []);

  if (error) return <div className="screen"><h1>Couldn't open local storage</h1><p>{error}</p></div>;
  if (!ready) return <div className="screen"><p className="muted">Loading…</p></div>;

  const nav: Nav = (r) => {
    setRoute(r);
    window.scrollTo(0, 0);
  };
  const home = () => nav({ name: "tab", tab: "home" });

  switch (route.name) {
    case "run":
      return <RunFlow reviewerId={route.reviewerId} nav={nav} />;
    case "practice":
      return <Practice reviewerId={route.reviewerId} mode={route.mode} topicIds={route.topicIds} onExit={() => nav({ name: "tab", tab: "play" })} nav={nav} />;
    case "mock":
      return <MockExam reviewerId={route.reviewerId} blueprint={route.blueprint} onExit={() => nav({ name: "tab", tab: "play" })} />;
  }

  const activeTab: Tab = route.name === "tab" ? route.tab : route.name === "reviewer" || route.name === "question" || route.name === "import" || route.name === "plan" || route.name === "assistant" ? "reviewers" : route.name === "shop" ? "profile" : "home";

  return (
    <div className="app">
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
      <nav className="tabbar" aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} className={`${t.id === "play" ? "play" : ""} ${activeTab === t.id ? "active" : ""}`} onClick={() => (t.id === "home" ? home() : nav({ name: "tab", tab: t.id }))} aria-current={activeTab === t.id ? "page" : undefined}>
            <span className="icon" aria-hidden>{t.icon}</span>
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
