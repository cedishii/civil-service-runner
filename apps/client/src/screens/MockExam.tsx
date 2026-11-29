import { useEffect, useMemo, useRef, useState } from "react";
import type { AnswerInput, GameQuestion, Question } from "@app/contracts";
import { CSE_MOCK_BLUEPRINTS } from "@app/content-meta";
import { checkAnswer, correctAnswerText, toGameQuestion } from "@app/questions";
import { RichText } from "../components/RichText";
import { store } from "../lib/store";

/** Timed mock exam: no feedback until submit, then score, breakdown by area, and full review. */
export function MockExam({ reviewerId, blueprint, onExit }: { reviewerId: string; blueprint: "professional" | "subprofessional" | "custom"; onExit: () => void }) {
  const exam = useMemo(() => buildExam(reviewerId, blueprint), [reviewerId, blueprint]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, AnswerInput>>({});
  const [text, setText] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [left, setLeft] = useState(exam.minutes * 60);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    if (submitted) return;
    const t = setInterval(() => setLeft((s) => s - 1), 1000);
    return () => clearInterval(t);
  }, [submitted]);
  useEffect(() => {
    if (left <= 0 && !submitted) void submit();
  });

  const submit = async () => {
    setSubmitted(true);
    const per = Math.round((Date.now() - startedAt.current) / Math.max(1, exam.items.length));
    for (const { q, gq } of exam.items) {
      const input = answers[q.id] ?? { kind: "skip" as const };
      await store.recordAnswer({ question: q, input, correct: checkAnswer(q, input), responseMs: per, mode: "mock_exam", choicesCount: gq.choices.length, timeAllowanceMs: null });
    }
  };

  if (!exam.items.length) return <div className="app"><div className="screen"><h1>Not enough questions</h1><p className="muted">This reviewer needs approved questions for a mock exam.</p><button className="btn primary" onClick={onExit}>Back</button></div></div>;

  if (submitted) {
    const results = exam.items.map(({ q }) => ({ q, ok: checkAnswer(q, answers[q.id] ?? { kind: "skip" }), given: answers[q.id] }));
    const score = results.filter((r) => r.ok).length;
    const areas = new Map<string, { n: number; ok: number }>();
    for (const r of results) {
      const a = r.q.topicPath[r.q.topicPath.length - 1] ?? "Other";
      const v = areas.get(a) ?? { n: 0, ok: 0 };
      v.n++;
      if (r.ok) v.ok++;
      areas.set(a, v);
    }
    const rating = (score / results.length) * 100;
    return (
      <div className="app">
        <div className="screen">
          <h1>{exam.title}: results</h1>
          <div className="card">
            <div className="big">{rating.toFixed(1)}%</div>
            <div className="muted">{score}/{results.length} correct{blueprint !== "custom" ? ` · the real exam needs 80.00% to pass` : ""}</div>
          </div>
          <h2>By area</h2>
          {[...areas.entries()].map(([a, v]) => (
            <div key={a} className="card">
              <div className="row spread"><span>{a}</span><span>{v.ok}/{v.n}</span></div>
              <div className="bar"><span style={{ width: `${(v.ok / v.n) * 100}%` }} /></div>
            </div>
          ))}
          <h2>Review</h2>
          {results.map(({ q, ok, given }, i) => (
            <div key={q.id} className={`card light`}>
              <div className="small" style={{ color: ok ? "var(--teal-500)" : "var(--coral-500)", fontWeight: 800 }}>{i + 1}. {ok ? "Correct" : given ? "Wrong" : "Not answered"}</div>
              <RichText text={q.prompt} />
              <p style={{ margin: "6px 0" }}><strong>Answer:</strong> <RichText className="inline" text={correctAnswerText(q)} /></p>
              {q.explanation && <RichText className="small" text={q.explanation} />}
            </div>
          ))}
          <button className="btn primary block" onClick={onExit}>Done</button>
          <p className="muted small">{exam.note}</p>
        </div>
      </div>
    );
  }

  const { q, gq } = exam.items[index]!;
  const given = answers[q.id];
  const typed = gq.choices.length === 0;
  const mm = Math.floor(Math.max(0, left) / 60);
  const ss = String(Math.max(0, left) % 60).padStart(2, "0");
  const answeredCount = Object.keys(answers).length;
  return (
    <div className="app">
      <div className="screen">
        <div className="row spread">
          <button className="btn ghost small" onClick={() => { if (confirm("Leave the exam? Your answers will be lost.")) onExit(); }}>✕</button>
          <strong>{exam.title}</strong>
          <span className={`chip ${left < 300 ? "bad" : "info"}`}>⏱ {mm}:{ss}</span>
        </div>
        <p className="muted small">Question {index + 1} of {exam.items.length} · {answeredCount} answered</p>
        <div className="qcard">
          <span className="topic">{gq.topicLabel}</span>
          <RichText className="prompt" text={gq.prompt} />
          {!typed &&
            gq.choices.map((c, i) => (
              <button key={c.id} className={`choice ${given?.kind === "choice" && given.choiceIds[0] === c.id ? "correct" : ""}`} onClick={() => setAnswers({ ...answers, [q.id]: { kind: "choice", choiceIds: [c.id] } })}>
                <span className="letter">{String.fromCharCode(65 + i)}</span>
                <RichText text={c.text} />
              </button>
            ))}
          {typed && (
            <input className="answer" value={given?.kind === "text" ? given.text : text} placeholder="Your answer" onChange={(e) => { setText(e.target.value); setAnswers({ ...answers, [q.id]: { kind: "text", text: e.target.value } }); }} />
          )}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="btn grow" disabled={index === 0} onClick={() => { setIndex(index - 1); setText(""); }}>← Previous</button>
          {index + 1 < exam.items.length ? (
            <button className="btn primary grow" onClick={() => { setIndex(index + 1); setText(""); }}>Next →</button>
          ) : (
            <button className="btn teal grow" onClick={() => { if (answeredCount === exam.items.length || confirm(`${exam.items.length - answeredCount} unanswered. Submit anyway?`)) void submit(); }}>Submit exam</button>
          )}
        </div>
        <div className="row wrap" style={{ gap: 4, marginTop: 12 }}>
          {exam.items.map((it, i) => (
            <button key={it.q.id} aria-label={`Go to question ${i + 1}`} className="btn small" style={{ minWidth: 36, padding: 4, background: i === index ? "var(--brass-500)" : answers[it.q.id] ? "var(--teal-500)" : "var(--ink-600)", color: i === index || answers[it.q.id] ? "var(--ink-900)" : undefined }} onClick={() => setIndex(i)}>{i + 1}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function buildExam(reviewerId: string, blueprint: "professional" | "subprofessional" | "custom") {
  const pool = store.activePool(reviewerId);
  const shuffle = <T,>(a: T[]) => [...a].sort(() => Math.random() - 0.5);
  let picked: Question[] = [];
  let title = "Mock exam";
  let minutes = 30;
  let note = "";
  if (blueprint === "custom") {
    picked = shuffle(pool).slice(0, Math.min(30, pool.length));
    minutes = Math.max(10, Math.round(picked.length * 1.2));
  } else {
    const bp = CSE_MOCK_BLUEPRINTS[blueprint];
    title = bp.title;
    const level = blueprint === "professional" ? "level:professional" : "level:subprofessional";
    let wanted = 0;
    for (const [area, n] of Object.entries(bp.areas)) {
      wanted += n;
      const candidates = pool.filter((q) => q.topicPath[1] === area && (q.tags ?? []).some((t) => t === "level:both" || t === level));
      picked.push(...shuffle(candidates).slice(0, n));
    }
    minutes = Math.round((bp.minutes * picked.length) / wanted);
    note = `Practice questions only, not official CSC items. ${picked.length < wanted ? `This mock has ${picked.length} of ${wanted} items because the question bank is smaller than the blueprint; time is scaled to match.` : ""}`;
  }
  const items = picked.map((q) => ({ q, gq: toGameQuestion(q, { gate: false }) as GameQuestion }));
  return { title, minutes, items, note };
}
