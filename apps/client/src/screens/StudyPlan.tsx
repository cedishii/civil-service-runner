import { useState } from "react";
import { makeStudyPlan } from "@app/learning";
import type { Nav } from "../App";
import { useAnalytics } from "../lib/derived";
import { store, useStore } from "../lib/store";

export function StudyPlanScreen({ reviewerId, nav }: { reviewerId: string; nav: Nav }) {
  const reviewer = useStore((s) => s.reviewers.find((r) => r.id === reviewerId));
  const a = useAnalytics(reviewerId);
  const [examDate, setExamDate] = useState(reviewer?.examDate ?? "");
  const [minutes, setMinutes] = useState(reviewer?.dailyMinutes ?? 30);
  const [days, setDays] = useState(6);
  if (!reviewer) return null;
  const plan = makeStudyPlan({
    questions: a.pool,
    seenIds: new Set(a.events.map((e) => e.questionId)),
    dueNext7: a.stats.dueToday + a.stats.dueNext7,
    examDate: examDate ? new Date(examDate) : null,
    dailyMinutes: minutes,
    daysPerWeek: days,
    now: new Date(),
  });
  const save = () => store.saveReviewer({ ...reviewer, examDate: examDate || undefined, dailyMinutes: minutes });

  return (
    <div className="screen">
      <button className="btn ghost small" onClick={() => nav({ name: "reviewer", id: reviewerId })}>← {reviewer.title}</button>
      <h1>Study plan</h1>
      <div className="card stack">
        <label className="lbl" htmlFor="ed">Exam date (optional)</label>
        <input id="ed" className="field" type="date" value={examDate} onChange={(e) => setExamDate(e.target.value)} />
        <label className="lbl">Daily study time: {minutes} min</label>
        <input type="range" min={10} max={180} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} style={{ width: "100%" }} />
        <label className="lbl">Study days per week: {days}</label>
        <input type="range" min={1} max={7} value={days} onChange={(e) => setDays(Number(e.target.value))} style={{ width: "100%" }} />
        <button className="btn primary block" onClick={save}>Save plan</button>
      </div>
      <div className="card">
        <div className="muted small">{examDate ? `${plan.daysLeft} days to the exam` : "No exam date: planned over 30 days"}</div>
        <div className="big">{plan.newPerDay} new + ~{plan.reviewsPerDay} reviews a day</div>
        <div className="muted">About {plan.minutesNeeded} minutes on study days</div>
        {plan.fits ? (
          <p style={{ color: "var(--teal-500)" }}>✓ This fits your {minutes} minutes a day.</p>
        ) : (
          <>
            <p style={{ color: "var(--coral-500)" }}>{plan.warning}</p>
            <ul className="small">{plan.options.map((o) => <li key={o}>{o}</li>)}</ul>
          </>
        )}
      </div>
      <p className="muted small">The plan is recalculated from your actual progress every time you open it. Estimates use typical minutes per question type until you have a week of history.</p>
    </div>
  );
}
