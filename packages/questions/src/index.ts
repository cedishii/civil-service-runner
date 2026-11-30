import type { AnswerFeedback, AnswerInput, Choice, GameQuestion, Question, ValidationStatus } from "@app/contracts";

// ---------- text and number normalisation ----------

/** Lowercase, strip accents/punctuation/extra spaces and leading articles for text answers. */
export function normalizeText(s: string): string {
  return s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[−–—]/g, "-") // unicode minus and dashes are meaningful
    .replace(/[^\p{L}\p{N}\s.-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(the|a|an|ang|si|mga) /, "")
    .replace(/\.$/, "");
}

/** Accepts "0.25", "1/4", "1 1/2", "25%", "1,000", "-3". Returns null if not a number. */
export function parseNumber(raw: string): number | null {
  const s = raw.trim().replace(/,/g, "").replace(/\s+/g, " ").replace(/^₱|^\$/, "");
  if (/^-?\d+(\.\d+)?\s?%$/.test(s)) return Number(s.replace(/\s?%$/, "")) / 100;
  const mixed = s.match(/^(-?\d+) (\d+)\/(\d+)$/);
  if (mixed) {
    const whole = Number(mixed[1]);
    const frac = Number(mixed[2]) / Number(mixed[3]);
    return whole < 0 ? whole - frac : whole + frac;
  }
  const frac = s.match(/^(-?\d+(?:\.\d+)?)\s?\/\s?(\d+(?:\.\d+)?)$/);
  if (frac) return Number(frac[2]) === 0 ? null : Number(frac[1]) / Number(frac[2]);
  if (/^-?\d*\.?\d+(e-?\d+)?$/i.test(s)) return Number(s);
  return null;
}

/** Levenshtein distance, for typo tolerance on longer typed answers. */
export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

// ---------- answers ----------

export function correctAnswerText(q: Question): string {
  const a = q.answer;
  if (a.choiceIds && q.choices) {
    return a.choiceIds.map((id) => q.choices!.find((c) => c.id === id)?.text ?? id).join(", ");
  }
  if (a.numeric) return a.latex ? `$${a.latex}$` : formatNumber(a.numeric.value, a.numeric.decimals) + (a.numeric.unit ? ` ${a.numeric.unit}` : "");
  if (a.textAccepted?.length) return a.textAccepted[0]!;
  if (a.order && q.choices) return a.order.map((id, i) => `${i + 1}. ${q.choices!.find((c) => c.id === id)?.text ?? id}`).join("  ");
  if (a.pairs) return a.pairs.map(([l, r]) => `${l} → ${r}`).join(", ");
  return "";
}

export function formatNumber(v: number, decimals?: number): string {
  if (decimals !== undefined) return v.toFixed(decimals);
  return Number.isInteger(v) ? String(v) : String(+v.toFixed(6));
}

/** Checks an answer against the key. Pure and deterministic. */
export function checkAnswer(q: Question, input: AnswerInput): boolean {
  const a = q.answer;
  switch (input.kind) {
    case "skip":
    case "timeout":
      return false;
    case "choice": {
      const key = new Set(a.choiceIds ?? []);
      return input.choiceIds.length === key.size && input.choiceIds.every((id) => key.has(id));
    }
    case "numeric":
      return checkNumeric(q, input.value) || checkText(q, input.raw);
    case "text": {
      if (a.numeric) {
        const v = parseNumber(input.text) ?? evaluateExpression(input.text);
        return v !== null && checkNumeric(q, v);
      }
      return checkText(q, input.text);
    }
    case "order":
      return !!a.order && a.order.length === input.order.length && a.order.every((id, i) => input.order[i] === id);
    case "pairs": {
      if (!a.pairs) return false;
      const key = new Map(a.pairs);
      return input.pairs.length === key.size && input.pairs.every(([l, r]) => key.get(l) === r);
    }
  }
}

function checkNumeric(q: Question, v: number): boolean {
  const n = q.answer.numeric;
  if (!n) return false;
  const tol = n.tolerance ?? (n.decimals !== undefined ? 0.5 * 10 ** -n.decimals : 1e-9 + Math.abs(n.value) * 1e-6);
  return Math.abs(v - n.value) <= tol + 1e-12;
}

function checkText(q: Question, raw: string): boolean {
  const given = normalizeText(raw);
  if (!given) return false;
  const accepted = (q.answer.textAccepted ?? []).map(normalizeText);
  if (accepted.includes(given)) return true;
  // forgive one typo per 8 characters on longer answers
  return accepted.some((acc) => acc.length >= 6 && editDistance(acc, given) <= Math.floor(acc.length / 8));
}

// ---------- game fit ----------

const words = (s: string) => s.replace(/\$[^$]*\$/g, " x ").split(/\s+/).filter(Boolean).length;
const hasLatex = (s: string) => /\$/.test(s);

/** Seconds allowed to answer (GAME_DESIGN §5). null = untimed checkpoint. */
export function timeAllowance(q: Question, choices: Choice[] = q.choices ?? []): number | null {
  if (q.type === "numeric" || q.type === "ordering" || q.type === "matching") return null;
  const base = q.type === "true_false" ? 3 : q.type === "mcq_single" || q.type === "mcq_multi" ? 4 : 6;
  let t = base + words(q.prompt) * 0.28 + choices.reduce((n, c) => n + words(c.text), 0) * 0.2;
  if (q.difficulty >= 4) t *= 1.5;
  if (hasLatex(q.prompt) || choices.some((c) => hasLatex(c.text))) t *= 2;
  return Math.round(t * 10) / 10;
}

const GATE_MAX_SECONDS = 15;
const GATE_CHOICE_WORDS = 8;
const GATE_PROMPT_WORDS = 40;
/** quick-fire gates: read at a glance on the run */
const QUICK_PROMPT_WORDS = 16;
const QUICK_CHOICE_WORDS = 5;

/**
 * Seconds a runner gets for an answer gate, from real reading and reaction times rather than a
 * fixed short window: ~170 words a minute for the question (0.35 s a word), a little faster for the
 * short choices, a second per choice to compare them, then 2.5 s to decide and steer into the lane.
 * Never under 6 s; harder and math questions get more.
 */
export function gateAllowance(q: Question, choices: Choice[]): number {
  let t = 2.5 + words(q.prompt) * 0.35 + choices.reduce((n, c) => n + words(c.text), 0) * 0.3 + choices.length * 1.0;
  if (q.difficulty >= 4) t *= 1.25;
  if (hasLatex(q.prompt) || choices.some((c) => hasLatex(c.text))) t *= 1.5;
  return Math.round(Math.max(6, t) * 10) / 10;
}

/**
 * Choices for an answer gate: true/false as is, MCQ reduced to the key plus two distractors
 * when every choice is short. Returns null when the question is not gate-friendly.
 */
export function gateChoices(q: Question, random: () => number = Math.random, quick = false): Choice[] | null {
  if (!q.choices || (q.type !== "mcq_single" && q.type !== "true_false")) return null;
  const choiceWords = quick ? QUICK_CHOICE_WORDS : GATE_CHOICE_WORDS;
  if (/\$\$/.test(q.prompt) || words(q.prompt) > (quick ? QUICK_PROMPT_WORDS : GATE_PROMPT_WORDS) || (quick && hasLatex(q.prompt))) return null;
  // with more than 3 choices only the key and two distractors are shown, so only those must be short
  const key0 = q.choices.find((c) => c.id === q.answer.choiceIds?.[0]);
  if (key0 && (words(key0.text) > choiceWords || hasLatex(key0.text))) return null;
  if (q.choices.length <= 3 && q.choices.some((c) => words(c.text) > choiceWords || hasLatex(c.text))) return null;
  const keyId = q.answer.choiceIds?.[0];
  const key = q.choices.find((c) => c.id === keyId);
  if (!key) return null;
  let picked: Choice[];
  if (q.choices.length <= 3) picked = [...q.choices];
  else {
    const distractors = q.choices.filter((c) => c.id !== keyId && words(c.text) <= choiceWords && !hasLatex(c.text) && !/all of the above|none of the above|lahat ng nabanggit/i.test(c.text));
    if (distractors.length < 2) return null;
    shuffle(distractors, random);
    picked = [key, ...distractors.slice(0, 2)];
  }
  // "all/none of the above" makes no sense once choices are dropped
  if (q.choices.length > 3 && /all of the above|none of the above/i.test(key.text)) return null;
  shuffle(picked, random);
  return gateAllowance(q, picked) <= GATE_MAX_SECONDS ? picked : null;
}

function shuffle<T>(arr: T[], random: () => number): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j] as T, arr[i] as T];
  }
  return arr;
}

export function sourceText(q: Question): string | undefined {
  const s = q.sources[0];
  const parts = [q.originLabel, s?.section, s?.page !== undefined ? `p. ${s.page}` : undefined].filter(Boolean);
  return parts.length ? parts.join(" · ") : undefined;
}

/**
 * Wraps a stored question as a GameQuestion. `onChecked` lets the learning system record the answer.
 */
export function toGameQuestion(
  q: Question,
  opts: { gate: boolean; quick?: boolean; random?: () => number; onChecked?: (correct: boolean, input: AnswerInput, responseMs: number, shown: Choice[]) => void },
): GameQuestion | null {
  const random = opts.random ?? Math.random;
  let choices: Choice[];
  if (opts.gate) {
    const g = gateChoices(q, random, opts.quick);
    if (!g) return null;
    choices = g;
  } else {
    choices = q.type === "ordering" ? shuffle([...(q.choices ?? [])], random) : q.type === "true_false" ? [...(q.choices ?? [])] : shuffle([...(q.choices ?? [])], random);
    // keep "all/none of the above" last
    choices.sort((a, b) => Number(/of the above/i.test(a.text)) - Number(/of the above/i.test(b.text)));
  }
  const allowance = opts.gate ? gateAllowance(q, choices) : null;
  return {
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    choices,
    topicLabel: q.topicPath[q.topicPath.length - 1] ?? "Question",
    timeAllowanceSec: allowance,
    gateEligible: opts.gate,
    check(input: AnswerInput, responseMs: number): AnswerFeedback {
      const correct = checkAnswer(q, input);
      opts.onChecked?.(correct, input, responseMs, choices);
      return { correct, correctAnswerText: correctAnswerText(q), explanation: q.explanation, sourceText: sourceText(q) };
    },
  };
}

// ---------- structural validation (deterministic checks) ----------

export interface ValidationReport {
  status: ValidationStatus;
  errors: string[];
  warnings: string[];
  /** Informational only; does not change the status. */
  infos: string[];
}

/**
 * Deterministic checks every question passes before it can be served (AI_SYSTEM §6, checks 1, 3 and 7).
 * Source support and AI verification are added by the reviewer pipeline.
 */
export function validateStructure(q: Question): ValidationReport {
  const errors: string[] = [];
  const warnings: string[] = [];
  const infos: string[] = [];
  if (!q.prompt.trim()) errors.push("empty prompt");
  // generated items must explain themselves; the user's own material often has no explanations
  if (!q.explanation.trim()) (q.origin === "generated" ? warnings : infos).push("no explanation");
  const a = q.answer;
  if (q.type === "mcq_single" || q.type === "true_false" || q.type === "mcq_multi") {
    const cs = q.choices ?? [];
    if (cs.length < 2) errors.push("needs at least 2 choices");
    const texts = cs.map((c) => normalizeText(c.text));
    if (new Set(texts).size !== texts.length) errors.push("duplicate choices");
    if (new Set(cs.map((c) => c.id)).size !== cs.length) errors.push("duplicate choice ids");
    const keys = a.choiceIds ?? [];
    if (q.type !== "mcq_multi" && keys.length !== 1) errors.push("single-answer question must have exactly one key");
    if (keys.some((k) => !cs.find((c) => c.id === k))) errors.push("key is not one of the choices");
    if (cs.some((c) => !c.text.trim())) errors.push("empty choice");
    if (cs.some((c) => /all of the above|none of the above/i.test(c.text))) warnings.push("uses all/none of the above");
    const key = cs.find((c) => c.id === keys[0]);
    if (key && cs.length >= 4) {
      const longest = Math.max(...cs.map((c) => c.text.length));
      const second = cs.map((c) => c.text.length).sort((x, y) => y - x)[1] ?? 0;
      if (key.text.length === longest && longest > second * 1.6) warnings.push("the key is much longer than the other choices");
    }
    if (/\b(not|except|hindi)\b/i.test(q.prompt) && !/\*\*|NOT|EXCEPT|HINDI/.test(q.prompt)) warnings.push("negative stem without emphasis");
  }
  if (q.type === "numeric") {
    if (!a.numeric || !Number.isFinite(a.numeric.value)) errors.push("numeric answer missing");
  }
  if (q.type === "identification" || q.type === "fill_blank") {
    if (!a.textAccepted?.length) errors.push("no accepted text answers");
  }
  if (q.type === "ordering" && (!a.order || a.order.length !== (q.choices ?? []).length)) errors.push("order key must list every item");
  if (q.origin === "generated" && q.sources.length === 0) errors.push("generated question without a source");
  const status: ValidationStatus = errors.length ? "failed_validation" : warnings.length ? "needs_review" : "validated";
  return { status, errors, warnings, infos };
}

/** Questions that may be served in study sessions (TD-013). */
export function isActive(q: Question, useValidatedUnreviewed: boolean): boolean {
  if (q.validationStatus !== "validated" && !(q.validationStatus === "needs_review" && q.approvalStatus === "approved")) return false;
  if (q.approvalStatus === "rejected") return false;
  return q.approvalStatus === "approved" || useValidatedUnreviewed;
}

// ---------- safe arithmetic (math keyboard answers) ----------

/**
 * Evaluates a small arithmetic expression without eval(): numbers, + - * / ^, parentheses,
 * sqrt(), pi, and implicit multiplication like 2(3). Accepts MathLive ASCII-math such as "(1)/(4)".
 * Returns null for anything else.
 */
export function evaluateExpression(src: string): number | null {
  const s = src
    .replace(/\s+/g, "")
    .replace(/·|×|\cdot|\times/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\pi|π/g, "pi")
    .replace(/,/g, "");
  let i = 0;
  const peek = () => s[i];
  const eat = (c: string) => (s[i] === c ? (i++, true) : false);
  function expr(): number {
    let v = term();
    for (;;) {
      if (eat("+")) v += term();
      else if (eat("-")) v -= term();
      else return v;
    }
  }
  function term(): number {
    let v = factor();
    for (;;) {
      if (eat("*")) v *= factor();
      else if (eat("/")) v /= factor();
      else if (peek() === "(" || peek() === "p" || peek() === "s") v *= factor(); // implicit multiplication
      else return v;
    }
  }
  function factor(): number {
    let v = unary();
    if (eat("^")) v = Math.pow(v, factor());
    return v;
  }
  function unary(): number {
    if (eat("-")) return -unary();
    if (eat("+")) return unary();
    return atom();
  }
  function atom(): number {
    if (eat("(")) {
      const v = expr();
      if (!eat(")")) throw new Error(")");
      return v;
    }
    if (s.startsWith("sqrt", i)) {
      i += 4;
      return Math.sqrt(atom());
    }
    if (s.startsWith("pi", i)) {
      i += 2;
      return Math.PI;
    }
    const m = s.slice(i).match(/^\d*\.?\d+(e-?\d+)?%?/i);
    if (!m) throw new Error("number");
    i += m[0].length;
    return m[0].endsWith("%") ? Number(m[0].slice(0, -1)) / 100 : Number(m[0]);
  }
  try {
    if (!s) return null;
    const v = expr();
    return i === s.length && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}
