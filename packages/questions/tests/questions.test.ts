import { describe, expect, it } from "vitest";
import type { Question } from "@app/contracts";
import { checkAnswer, correctAnswerText, gateChoices, isActive, normalizeText, parseNumber, timeAllowance, toGameQuestion, validateStructure } from "../src";

const base = (over: Partial<Question>): Question => ({
  id: "q1",
  reviewerId: "r",
  topicId: "t",
  topicPath: ["Subject", "Topic"],
  type: "mcq_single",
  difficulty: 2,
  prompt: "Capital of the Philippines?",
  choices: [
    { id: "a", text: "Cebu" },
    { id: "b", text: "Manila" },
    { id: "c", text: "Davao" },
    { id: "d", text: "Iloilo" },
  ],
  answer: { choiceIds: ["b"] },
  explanation: "Manila is the capital.",
  origin: "user",
  sources: [],
  validationStatus: "validated",
  approvalStatus: "approved",
  version: 1,
  createdAt: "",
  updatedAt: "",
  ...over,
});

describe("parsing and normalisation", () => {
  it("parses numbers in common formats", () => {
    expect(parseNumber("0.25")).toBe(0.25);
    expect(parseNumber("1/4")).toBe(0.25);
    expect(parseNumber("1 1/2")).toBe(1.5);
    expect(parseNumber("-1 1/2")).toBe(-1.5);
    expect(parseNumber("25%")).toBe(0.25);
    expect(parseNumber("1,000")).toBe(1000);
    expect(parseNumber("₱1,250")).toBe(1250);
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("1/0")).toBeNull();
  });
  it("normalises text answers", () => {
    expect(normalizeText("  The Photosynthesis. ")).toBe("photosynthesis");
    expect(normalizeText("Ánimo")).toBe("animo");
  });
});

describe("checkAnswer", () => {
  it("multiple choice", () => {
    const q = base({});
    expect(checkAnswer(q, { kind: "choice", choiceIds: ["b"] })).toBe(true);
    expect(checkAnswer(q, { kind: "choice", choiceIds: ["a"] })).toBe(false);
    expect(checkAnswer(q, { kind: "skip" })).toBe(false);
    expect(checkAnswer(q, { kind: "timeout" })).toBe(false);
  });
  it("numeric with fractions, decimals and rounding", () => {
    const q = base({ type: "numeric", choices: undefined, answer: { numeric: { value: 7 / 12 } } });
    expect(checkAnswer(q, { kind: "numeric", value: 7 / 12, raw: "7/12" })).toBe(true);
    expect(checkAnswer(q, { kind: "text", text: "7/12" })).toBe(true);
    expect(checkAnswer(q, { kind: "text", text: "0.58" })).toBe(false);
    const r = base({ type: "numeric", choices: undefined, answer: { numeric: { value: 78.54, decimals: 2 } } });
    expect(checkAnswer(r, { kind: "text", text: "78.54" })).toBe(true);
    expect(checkAnswer(r, { kind: "text", text: "78.5" })).toBe(false);
  });
  it("identification forgives case, articles and small typos", () => {
    const q = base({ type: "identification", choices: undefined, answer: { textAccepted: ["photosynthesis"] } });
    expect(checkAnswer(q, { kind: "text", text: "Photosynthesis" })).toBe(true);
    expect(checkAnswer(q, { kind: "text", text: "the photosynthesis" })).toBe(true);
    expect(checkAnswer(q, { kind: "text", text: "photosyntesis" })).toBe(true);
    expect(checkAnswer(q, { kind: "text", text: "respiration" })).toBe(false);
  });
  it("ordering", () => {
    const q = base({ type: "ordering", answer: { order: ["a", "b", "c", "d"] } });
    expect(checkAnswer(q, { kind: "order", order: ["a", "b", "c", "d"] })).toBe(true);
    expect(checkAnswer(q, { kind: "order", order: ["b", "a", "c", "d"] })).toBe(false);
    expect(correctAnswerText(q)).toContain("1. Cebu");
  });
});

describe("game fit", () => {
  it("gives longer allowances to longer and mathematical questions", () => {
    const short = timeAllowance(base({}))!;
    const long = timeAllowance(base({ prompt: "Which of the following cities served as the capital of the Philippines during the period described in the passage above?" }))!;
    const math = timeAllowance(base({ prompt: "What is $\\frac{1}{2}$ of 10?" }))!;
    expect(long).toBeGreaterThan(short);
    expect(math).toBeGreaterThan(short);
    expect(timeAllowance(base({ type: "numeric" }))).toBeNull();
  });
  it("reduces a 4-choice MCQ to the key plus two distractors for a gate", () => {
    const g = gateChoices(base({}), () => 0.3)!;
    expect(g).toHaveLength(3);
    expect(g.map((c) => c.id)).toContain("b");
  });
  it("refuses long or LaTeX choices for gates", () => {
    expect(gateChoices(base({ choices: [{ id: "a", text: "$x^2$" }, { id: "b", text: "y" }], answer: { choiceIds: ["b"] } }))).toBeNull();
    expect(gateChoices(base({ choices: [{ id: "a", text: "one two three four five six seven eight nine" }, { id: "b", text: "y" }] }))).toBeNull();
    // up to 8 words a choice now fits a gate: the panel shows the full text, the lanes only the letter
    expect(gateChoices(base({ choices: [{ id: "a", text: "one two three four five six seven" }, { id: "b", text: "y" }] }))).not.toBeNull();
  });
  it("quick-fire gates (hard pace) only take questions you can read at a glance", () => {
    expect(gateChoices(base({}), () => 0.3, true)).not.toBeNull();
    // a long prompt or a long choice is fine for a normal gate, not for a quick one
    const longPrompt = base({ prompt: "Which of the following cities has served as the official capital of the Philippines since the year 1976?" });
    expect(gateChoices(longPrompt)).not.toBeNull();
    expect(gateChoices(longPrompt, Math.random, true)).toBeNull();
    const longChoice = base({ choices: [{ id: "a", text: "the city of Cebu in the Visayas" }, { id: "b", text: "Manila" }, { id: "c", text: "Davao" }], answer: { choiceIds: ["b"] } });
    expect(gateChoices(longChoice)).not.toBeNull();
    expect(gateChoices(longChoice, Math.random, true)).toBeNull();
    // with 4+ choices, a long distractor is simply left out
    const oneLong = base({ choices: [{ id: "a", text: "Cebu" }, { id: "b", text: "Manila" }, { id: "c", text: "Davao" }, { id: "d", text: "the city of Iloilo in Panay" }] });
    for (let i = 0; i < 10; i++) expect(gateChoices(oneLong, Math.random, true)!.map((c) => c.id)).not.toContain("d");
    expect(toGameQuestion(longPrompt, { gate: true, quick: true })).toBeNull();
  });
  it("wraps a question for the game and reports answers", () => {
    const seen: boolean[] = [];
    const gq = toGameQuestion(base({}), { gate: false, onChecked: (c) => seen.push(c) })!;
    const fb = gq.check({ kind: "choice", choiceIds: ["b"] }, 1000);
    expect(fb.correct).toBe(true);
    expect(seen).toEqual([true]);
    expect(gq.choices).toHaveLength(4);
  });
});

describe("structural validation", () => {
  it("passes a clean question", () => {
    expect(validateStructure(base({})).status).toBe("validated");
  });
  it("fails a key that is not a choice, duplicates, and missing sources on generated items", () => {
    expect(validateStructure(base({ answer: { choiceIds: ["z"] } })).status).toBe("failed_validation");
    expect(validateStructure(base({ choices: [{ id: "a", text: "X" }, { id: "b", text: "x" }] })).errors).toContain("duplicate choices");
    expect(validateStructure(base({ origin: "generated" })).errors).toContain("generated question without a source");
  });
  it("warns on all-of-the-above and the longest-option cue", () => {
    const w = validateStructure(base({ choices: [{ id: "a", text: "A" }, { id: "b", text: "This is by far the longest and most detailed option" }, { id: "c", text: "C" }, { id: "d", text: "All of the above" }] }));
    expect(w.status).toBe("needs_review");
    expect(w.warnings.length).toBeGreaterThanOrEqual(2);
  });
  it("only serves validated + approved items, or validated items when the opt-in is on", () => {
    expect(isActive(base({}), false)).toBe(true);
    expect(isActive(base({ approvalStatus: "unreviewed" }), false)).toBe(false);
    expect(isActive(base({ approvalStatus: "unreviewed" }), true)).toBe(true);
    expect(isActive(base({ validationStatus: "low_confidence" }), true)).toBe(false);
    expect(isActive(base({ validationStatus: "failed_validation" }), true)).toBe(false);
  });
});

import { evaluateExpression } from "../src";
describe("evaluateExpression", () => {
  it("handles math-keyboard output safely", () => {
    expect(evaluateExpression("(1)/(4)")).toBe(0.25);
    expect(evaluateExpression("2^3*2^4")).toBe(128);
    expect(evaluateExpression("sqrt(81+144)")).toBe(15);
    expect(evaluateExpression("2(3+4)")).toBe(14);
    expect(evaluateExpression("-1/2")).toBe(-0.5);
    expect(evaluateExpression("8+4*3^2-6/2")).toBe(41);
    expect(evaluateExpression("alert(1)")).toBeNull();
    expect(evaluateExpression("1+")).toBeNull();
  });
});
