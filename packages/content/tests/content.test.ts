import { describe, expect, it } from "vitest";
import { checkAnswer, validateStructure } from "@app/questions";
import { bundledReviewers, civilServiceReviewer, mathStarterReviewer } from "../src";

describe("bundled Civil Service reviewer", () => {
  const r = civilServiceReviewer();
  it("loads all community questions with attribution", () => {
    expect(r.questions.length).toBe(680);
    expect(r.attribution).toMatch(/MIT/);
    expect(new Set(r.questions.map((q) => q.id)).size).toBe(r.questions.length);
  });
  it("covers every exam area", () => {
    const areas = new Set(r.questions.map((q) => q.topicPath[1]));
    for (const a of ["Verbal Ability", "Numerical Ability", "Analytical Ability", "Clerical Ability", "General Information", "Philippine Constitution", "RA 6713 (Code of Conduct)", "Peace and Human Rights", "Environmental Management"]) expect(areas).toContain(a);
  });
  it("every key points to a real choice; most items pass structural validation", () => {
    for (const q of r.questions) expect(q.choices!.some((c) => c.id === q.answer.choiceIds![0]), q.id).toBe(true);
    const failed = r.questions.filter((q) => q.validationStatus === "failed_validation");
    expect(failed.length / r.questions.length).toBeLessThan(0.02);
    for (const q of failed) expect(q.approvalStatus).toBe("rejected");
  });
});

describe("math starter (original)", () => {
  const r = mathStarterReviewer();
  it("all questions pass structural validation", () => {
    for (const q of r.questions) expect(validateStructure(q).errors, q.id).toEqual([]);
  });
  it("numeric keys match an independent recomputation", () => {
    const expected: Record<string, number> = {
      "math-frac-add": 1 / 3 + 1 / 4,
      "math-frac-mul": (2 / 5) * (15 / 8),
      "math-frac-div": 3 / 4 / (3 / 8),
      "math-frac-mixed": 2.5 - (1 + 2 / 3),
      "math-pct-of": 0.15 * 240,
      "math-pct-what": (18 / 72) * 100,
      "math-pct-discount": 1250 * 0.8,
      "math-pct-increase": ((23000 - 20000) / 20000) * 100,
      "math-ratio-share": (900 / 5) * 3,
      "math-ratio-prop": (120 / 4) * 10,
      "math-ratio-inverse": (6 * 10) / 15,
      "math-eq-linear": (11 + 7) / 3,
      "math-eq-both": (18 - 3) / (5 - 2),
      "math-eq-frac": (5 - 2) * 4,
      "math-eq-quad-formula": (-2 + Math.sqrt(4 + 60)) / 2,
      "math-exp-rules": 2 ** 3 * 2 ** 4,
      "math-exp-neg": 4 ** -0.5,
      "math-avg-mean": (4 + 8 + 15 + 16 + 23 + 42) / 6,
      "math-avg-median": (5 + 7) / 2,
      "math-avg-missing": 5 * 20 - (18 + 22 + 25 + 15),
      "math-prob-dice": 6 / 36,
      "math-prob-coins": 3 / 8,
      "math-word-speed": 45 / 1.5,
      "math-word-work": 1 / (1 / 6 + 1 / 3),
      "math-word-age": 3 * 12,
      "math-word-interest": 10000 * 0.05 * 3,
      "math-geo-area": 12 * 7.5,
      "math-geo-circle": Math.round(3.1416 * 25 * 100) / 100,
      "math-geo-pythag": Math.hypot(9, 12),
      "math-ops-order": 8 + 4 * 3 ** 2 - 6 / 2,
      "math-terms-gcf": 12,
      "math-terms-lcm": 24,
    };
    for (const [id, value] of Object.entries(expected)) {
      const q = r.questions.find((x) => x.id === id);
      expect(q, id).toBeDefined();
      expect(checkAnswer(q!, { kind: "numeric", value, raw: String(value) }), id).toBe(true);
    }
    // the age problem really satisfies its condition
    expect(36 + 12).toBe(2 * (12 + 12));
  });
  it("is part of the bundled list", () => {
    expect(bundledReviewers().map((b) => b.id)).toEqual(["bundled-cse", "bundled-math"]);
  });
});
