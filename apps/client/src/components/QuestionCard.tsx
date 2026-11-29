import { useEffect, useRef, useState } from "react";
import type { AnswerFeedback, AnswerInput, GameQuestion } from "@app/contracts";
import { evaluateExpression, parseNumber } from "@app/questions";
import { MathField } from "./MathField";
import { RichText } from "./RichText";

interface Props {
  question: GameQuestion;
  /** Called with the answer; returns the feedback to show. */
  onAnswer: (input: AnswerInput) => AnswerFeedback | null;
  onContinue: () => void;
  onReport?: () => void;
  allowSkip?: boolean;
  continueLabel?: string;
  header?: string;
}

/** One question card, used by checkpoints, doors, guardians, practice and the error notebook. */
export function QuestionCard({ question, onAnswer, onContinue, onReport, allowSkip, continueLabel = "Continue", header }: Props) {
  const [feedback, setFeedback] = useState<AnswerFeedback | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [mathMode, setMathMode] = useState(false);
  const [order, setOrder] = useState<string[]>(() => question.choices.map((c) => c.id));
  const inputRef = useRef<HTMLInputElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setFeedback(null);
    setPicked(null);
    setText("");
    setOrder(question.choices.map((c) => c.id));
    inputRef.current?.focus();
  }, [question]);
  useEffect(() => {
    if (feedback) continueRef.current?.focus();
  }, [feedback]);

  const submit = (input: AnswerInput) => {
    if (feedback) return;
    const fb = onAnswer(input);
    if (fb) setFeedback(fb);
  };

  const typed = question.type === "identification" || question.type === "fill_blank" || question.type === "numeric";
  const ordering = question.type === "ordering";

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (feedback && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        onContinue();
        return;
      }
      if (!feedback && !typed && !ordering) {
        const idx = Number(e.key) - 1;
        const c = question.choices[idx];
        if (c) {
          setPicked(c.id);
          submit({ kind: "choice", choiceIds: [c.id] });
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  const submitTyped = () => {
    if (!text.trim()) return;
    if (question.type === "numeric") {
      const value = parseNumber(text) ?? evaluateExpression(text);
      submit(value === null ? { kind: "text", text } : { kind: "numeric", value, raw: text });
    } else submit({ kind: "text", text });
  };

  return (
    <div className="qcard" role="dialog" aria-label="Question">
      <div className="row spread">
        <span className="topic">{header ?? question.topicLabel}</span>
        {onReport && (
          <button className="btn ghost small" style={{ color: "var(--ink-600)", borderColor: "var(--paper-200)" }} onClick={onReport}>
            Report
          </button>
        )}
      </div>
      <RichText className="prompt" text={question.prompt} />

      {!typed && !ordering &&
        question.choices.map((c, i) => {
          const state = feedback && picked === c.id ? (feedback.correct ? "correct" : "wrong") : "";
          return (
            <button
              key={c.id}
              className={`choice ${state}`}
              disabled={!!feedback}
              onClick={() => {
                setPicked(c.id);
                submit({ kind: "choice", choiceIds: [c.id] });
              }}
            >
              <span className="letter">{String.fromCharCode(65 + i)}</span>
              <RichText text={c.text} />
            </button>
          );
        })}

      {ordering && (
        <div>
          <p className="small" style={{ color: "var(--ink-600)" }}>Put these in order (top = first).</p>
          {order.map((id, i) => {
            const c = question.choices.find((x) => x.id === id)!;
            return (
              <div key={id} className="choice" style={{ cursor: "default" }}>
                <span className="letter">{i + 1}</span>
                <RichText className="grow" text={c.text} />
                <button className="btn small ghost" style={{ color: "var(--ink-900)" }} disabled={!!feedback || i === 0} onClick={() => setOrder(move(order, i, -1))} aria-label="Move up">↑</button>
                <button className="btn small ghost" style={{ color: "var(--ink-900)" }} disabled={!!feedback || i === order.length - 1} onClick={() => setOrder(move(order, i, 1))} aria-label="Move down">↓</button>
              </div>
            );
          })}
          {!feedback && (
            <button className="btn primary block" onClick={() => submit({ kind: "order", order })}>
              Check order
            </button>
          )}
        </div>
      )}

      {typed && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitTyped();
          }}
        >
          {question.type === "numeric" && (
            <button type="button" className="btn small ghost" style={{ color: "var(--ink-600)", borderColor: "var(--paper-200)", marginBottom: 8 }} onClick={() => setMathMode((m) => !m)}>
              {mathMode ? "Use plain keyboard" : "Use math keyboard (fractions, powers, roots)"}
            </button>
          )}
          {mathMode && question.type === "numeric" ? (
            <MathField disabled={!!feedback} onChange={(ascii) => setText(ascii)} />
          ) : (
          <input
            ref={inputRef}
            className="answer"
            inputMode={question.type === "numeric" ? "decimal" : "text"}
            placeholder={question.type === "numeric" ? "Type a number (e.g. 0.25 or 1/4)" : "Type your answer"}
            value={text}
            disabled={!!feedback}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
          />
          )}
          {!feedback && (
            <button className="btn primary block" style={{ marginTop: 10 }} type="submit">
              Submit
            </button>
          )}
        </form>
      )}

      {!feedback && allowSkip && (
        <button className="btn ghost block" style={{ marginTop: 8, color: "var(--ink-600)", borderColor: "var(--paper-200)" }} onClick={() => submit({ kind: "skip" })}>
          I don't know
        </button>
      )}

      {feedback && (
        <div className={`feedback ${feedback.correct ? "ok" : "bad"}`} aria-live="polite">
          <strong>{feedback.correct ? "✓ Correct" : "✗ Not quite"}</strong>
          {!feedback.correct && (
            <div style={{ marginTop: 4 }}>
              Answer: <RichText text={feedback.correctAnswerText} className="inline" />
            </div>
          )}
          {feedback.explanation && <RichText text={feedback.explanation} className="small" />}
          {feedback.sourceText && <div className="src">Source: {feedback.sourceText}</div>}
          <button ref={continueRef} className="btn primary block" style={{ marginTop: 10 }} onClick={onContinue}>
            {continueLabel}
          </button>
        </div>
      )}
    </div>
  );
}

function move<T>(arr: T[], i: number, d: number): T[] {
  const out = [...arr];
  const j = i + d;
  [out[i], out[j]] = [out[j] as T, out[i] as T];
  return out;
}
