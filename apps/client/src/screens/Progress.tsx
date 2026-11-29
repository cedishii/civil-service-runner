import { useState } from "react";
import type { Nav } from "../App";
import { pct, useAnalytics } from "../lib/derived";
import { useStore } from "../lib/store";

export function Progress({ nav }: { nav: Nav }) {
  const reviewers = useStore((s) => s.reviewers);
  const profile = useStore((s) => s.profile);
  const [reviewerId, setReviewerId] = useState<string | null>(null);
  const a = useAnalytics(reviewerId);
  const weak = a.topics.filter((t) => t.mastery !== null && t.mastery < 0.8).sort((x, y) => (x.mastery ?? 0) - (y.mastery ?? 0));
  const strong = a.topics.filter((t) => t.mastery !== null && t.mastery >= 0.8).sort((x, y) => (y.mastery ?? 0) - (x.mastery ?? 0));

  return (
    <div className="screen">
      <h1>Progress</h1>
      <select className="field" value={reviewerId ?? ""} onChange={(e) => setReviewerId(e.target.value || null)} aria-label="Reviewer">
        <option value="">All reviewers</option>
        {reviewers.map((r) => (
          <option key={r.id} value={r.id}>{r.title}</option>
        ))}
      </select>

      <div className="card" style={{ marginTop: 12 }}>
        <div className="row spread">
          <div>
            <div className="muted small">Overall mastery</div>
            <div className="big">{pct(a.overall)}</div>
          </div>
          <div style={{ textAlign: "right" }} className="small">
            <div>{a.stats.answered} answered · {pct(a.stats.answered ? a.stats.correct / a.stats.answered : null)} correct</div>
            <div>{a.stats.mastered} questions mastered</div>
            <div>Accuracy 7d {pct(a.stats.accuracy7d)} · 30d {pct(a.stats.accuracy30d)}</div>
          </div>
        </div>
        {a.overall === null && <p className="muted small">Mastery appears once a topic has at least 5 answers across 3 different questions.</p>}
      </div>

      <div className="card row spread">
        <div><div className="muted small">Study time</div><strong>{a.stats.studyMinutes} min</strong></div>
        <div><div className="muted small">Game time</div><strong>{Math.round(profile.gameMs / 60000)} min</strong></div>
        <div><div className="muted small">Streak</div><strong>{a.stats.streakDays} day{a.stats.streakDays === 1 ? "" : "s"}</strong></div>
        <div><div className="muted small">Due</div><strong>{a.stats.dueToday} today</strong></div>
      </div>

      {weak.length > 0 && (
        <>
          <h2>Weak topics</h2>
          {weak.map((t) => (
            <div key={t.topicId} className="card">
              <div className="row spread">
                <span>{t.label}</span>
                <button className="btn small teal" onClick={() => nav({ name: "practice", reviewerId, mode: "practice", topicIds: [t.topicId] })}>Practise</button>
              </div>
              <TopicBar mastery={t.mastery} coverage={t.coverage} />
            </div>
          ))}
        </>
      )}
      {strong.length > 0 && (
        <>
          <h2>Strongest</h2>
          {strong.slice(0, 5).map((t) => (
            <div key={t.topicId} className="card">
              <div className="row spread"><span>{t.label}</span><span className="chip ok">{t.level}</span></div>
              <TopicBar mastery={t.mastery} coverage={t.coverage} />
            </div>
          ))}
        </>
      )}

      <h2>All topics</h2>
      {a.topics.map((t) => (
        <div key={t.topicId} className="card">
          <div className="row spread">
            <span>{t.label}</span>
            <span className={`chip ${t.level === "Mastered" || t.level === "Strong" ? "ok" : t.level === "Learning" ? "bad" : t.level === "Practising" ? "warn" : ""}`}>{t.level}</span>
          </div>
          <TopicBar mastery={t.mastery} coverage={t.coverage} />
          <div className="muted small">{t.distinctSeen}/{t.total} questions seen · {t.attempts} answers</div>
        </div>
      ))}
    </div>
  );
}

function TopicBar({ mastery, coverage }: { mastery: number | null; coverage: number }) {
  return (
    <div style={{ marginTop: 6 }}>
      <div className="row small spread"><span>Mastery {pct(mastery)}</span><span className="muted">Coverage {pct(coverage)}</span></div>
      <div className="bar"><span style={{ width: `${(mastery ?? 0) * 100}%` }} /></div>
    </div>
  );
}
