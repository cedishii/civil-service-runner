import { useEffect, useMemo, useRef, useState } from "react";
import type { AnswerInput, GameQuestion, Question } from "@app/contracts";
import { Rating, buildSession, errorNotebook, type Grade } from "@app/learning";
import { correctAnswerText, toGameQuestion } from "@app/questions";
import type { Nav } from "../App";
import { QuestionCard } from "../components/QuestionCard";
import { RichText } from "../components/RichText";
import { ReportDialog } from "../components/ReportDialog";
import { store } from "../lib/store";
import { checkAchievements } from "../lib/achievements";

export type PracticeMode = "practice" | "notebook" | "flashcards";

/** Calm study modes: practice cards, error notebook retries, and self-rated flashcards. */
export function Practice({ reviewerId, mode, topicIds, onExit }: { reviewerId: string | null; mode: PracticeMode; topicIds?: string[]; onExit: () => void; nav: Nav }) {
  const items = useMemo<Question[]>(() => {
    if (mode === "notebook") return errorNotebook(store.questionsOf(reviewerId), store.eventsOf(reviewerId)).map((n) => n.question).slice(0, 20);
    const plan = buildSession({ questions: store.activePool(reviewerId), cards: store.state.cards, events: store.eventsOf(reviewerId), scheduler: store.scheduler, now: new Date(), size: mode === "flashcards" ? 15 : 10, topicIds });
    return plan.items;
  }, [mode, reviewerId, topicIds]);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const [reporting, setReporting] = useState<string | null>(null);
  const shownAt = useRef(Date.now());
  const q = items[index];
  const gq = useMemo<GameQuestion | null>(() => (q ? toGameQuestion(q, { gate: false }) : null), [q]);

  const finished = !!items.length && index >= items.length;
  useEffect(() => {
    if (finished) void checkAchievements();
  }, [finished]);

  const next = () => {
    shownAt.current = Date.now();
    setIndex((i) => i + 1);
  };

  if (!items.length)
    return (
      <div className="app">
        <div className="screen">
          <h1>Nothing to practise</h1>
          <p className="muted">{mode === "notebook" ? "Your error notebook is empty. Nice." : "No active questions here yet. Approve some questions or import a document."}</p>
          <button className="btn primary" onClick={onExit}>Back</button>
        </div>
      </div>
    );

  if (!q || !gq) {
    const ok = results.filter(Boolean).length;
    return (
      <div className="app">
        <div className="screen">
          <h1>Session complete</h1>
          <div className="card">
            <div className="big">
              {ok}/{results.length}
            </div>
            <p className="muted">{mode === "flashcards" ? "cards you knew" : "correct"}. Your reviews are scheduled.</p>
          </div>
          <button className="btn primary block" onClick={onExit}>Done</button>
        </div>
      </div>
    );
  }

  const header = `${mode === "notebook" ? "Mistake retry" : mode === "flashcards" ? "Flashcard" : "Practice"} · ${index + 1}/${items.length} · ${q.topicPath[q.topicPath.length - 1]}`;

  return (
    <div className="app">
      <div className="screen">
        <div className="row spread">
          <button className="btn ghost small" onClick={onExit}>✕ End</button>
          <span className="muted small">{index + 1} of {items.length}</span>
        </div>
        <div className="bar" style={{ margin: "10px 0 16px" }}>
          <span style={{ width: `${(index / items.length) * 100}%` }} />
        </div>
        {mode === "flashcards" ? (
          <Flashcard
            key={q.id}
            question={q}
            header={header}
            onRate={(rating) => {
              const correct = rating !== Rating.Again;
              void store.recordAnswer({ question: q, input: { kind: "skip" }, correct, responseMs: Date.now() - shownAt.current, mode: "flashcards", choicesCount: 0, timeAllowanceMs: null, ratingOverride: rating });
              setResults((r) => [...r, correct]);
              next();
            }}
            onReport={() => setReporting(q.id)}
          />
        ) : (
          <QuestionCard
            question={gq}
            header={header}
            allowSkip
            onAnswer={(input: AnswerInput) => {
              const fb = gq.check(input, Date.now() - shownAt.current);
              void store.recordAnswer({ question: q, input, correct: fb.correct, responseMs: Date.now() - shownAt.current, mode: mode === "notebook" ? "error_notebook" : "practice", choicesCount: gq.choices.length, timeAllowanceMs: null });
              setResults((r) => [...r, fb.correct]);
              return fb;
            }}
            onContinue={next}
            onReport={() => setReporting(q.id)}
            continueLabel={index + 1 < items.length ? "Next" : "Finish"}
          />
        )}
        {q.solutionSteps && mode !== "flashcards" && results.length > index && (
          <div className="card small">
            <strong>Steps</strong>
            {q.solutionSteps.map((s, i) => (
              <RichText key={i} text={`${i + 1}. ${s}`} />
            ))}
          </div>
        )}
      </div>
      {reporting && <ReportDialog questionId={reporting} onClose={() => setReporting(null)} />}
    </div>
  );
}

function Flashcard({ question, header, onRate, onReport }: { question: Question; header: string; onRate: (r: Grade) => void; onReport: () => void }) {
  const [flipped, setFlipped] = useState(false);
  return (
    <div className="qcard">
      <div className="row spread">
        <span className="topic">{header}</span>
        <button className="btn ghost small" style={{ color: "var(--ink-600)", borderColor: "var(--paper-200)" }} onClick={onReport}>Report</button>
      </div>
      <RichText className="prompt" text={question.prompt} />
      {!flipped ? (
        <button className="btn primary block" onClick={() => setFlipped(true)}>Show answer</button>
      ) : (
        <>
          <div className="feedback ok">
            <strong><RichText text={correctAnswerText(question)} /></strong>
            {question.explanation && <RichText className="small" text={question.explanation} />}
          </div>
          <p className="small" style={{ color: "var(--ink-600)" }}>How well did you know it?</p>
          <div className="row">
            <button className="btn danger grow small" onClick={() => onRate(Rating.Again)}>Didn't know</button>
            <button className="btn grow small" style={{ background: "var(--paper-200)", color: "var(--ink-900)" }} onClick={() => onRate(Rating.Hard)}>Hard</button>
            <button className="btn teal grow small" onClick={() => onRate(Rating.Good)}>Knew it</button>
            <button className="btn primary grow small" onClick={() => onRate(Rating.Easy)}>Easy</button>
          </div>
        </>
      )}
    </div>
  );
}
