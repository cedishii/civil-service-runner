import type { Nav } from "../App";
import { APP_DISPLAY_NAME } from "../config";
import { level, pct, useAnalytics } from "../lib/derived";
import { store, useStore } from "../lib/store";

export function Home({ nav }: { nav: Nav }) {
  const profile = useStore((s) => s.profile);
  const settings = useStore((s) => s.settings);
  const reviewers = useStore((s) => s.reviewers);
  const a = useAnalytics(null);
  const last = profile.lastReviewerId ? store.reviewer(profile.lastReviewerId) : reviewers[0];
  const goal = settings.dailyGoal;
  const lv = level(profile.xp);
  const weak = a.topics.filter((t) => t.mastery !== null && t.mastery < 0.8).sort((x, y) => (x.mastery ?? 0) - (y.mastery ?? 0)).slice(0, 3);

  return (
    <div className="screen">
      <div className="row spread">
        <h1>{APP_DISPLAY_NAME}</h1>
        <span className="chip info">Lv {lv.lvl}</span>
      </div>

      <div className="card">
        <div className="row spread">
          <div>
            <div className="muted small">Daily goal</div>
            <div className="big">
              {Math.min(a.answeredToday, goal)}/{goal}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div className="muted small">Streak</div>
            <div className="big">🔥 {a.stats.streakDays}</div>
          </div>
        </div>
        <div className="bar" style={{ marginTop: 8 }} aria-label="Daily goal progress">
          <span style={{ width: `${Math.min(100, (a.answeredToday / goal) * 100)}%` }} />
        </div>
      </div>

      <div className="card">
        <div className="row spread">
          <strong>{a.stats.dueToday} reviews due today</strong>
          <span className="muted small">{a.stats.dueNext7} more this week</span>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn primary grow" onClick={() => nav({ name: "run", reviewerId: last?.id ?? null, mode: (localStorage.getItem("last-mode") as "city" | "temple") ?? "city" })}>
            ▶ Play
          </button>
          <button className="btn teal" onClick={() => nav({ name: "practice", reviewerId: last?.id ?? null, mode: "practice" })}>
            Practice
          </button>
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

const short = (s: string) => (s.length > 18 ? s.slice(0, 17) + "…" : s);
