import type { Question } from "@app/contracts";
import { correctAnswerText, normalizeText, validateStructure } from "@app/questions";

const norm = (s: string) => normalizeText(s).replace(/\s+/g, " ");

/** Share of the quote's words that appear, in order-insensitive windows, in the source text. */
export function quoteSupport(quote: string, source: string): number {
  const q = norm(quote);
  const s = norm(source);
  if (!q) return 0;
  if (s.includes(q)) return 1;
  const words = q.split(" ");
  const have = new Set(s.split(" "));
  return words.filter((w) => have.has(w)).length / words.length;
}

/** Word-set similarity, used for duplicate detection. */
export function similarity(a: string, b: string): number {
  const A = new Set(norm(a).split(" ").filter((w) => w.length > 2));
  const B = new Set(norm(b).split(" ").filter((w) => w.length > 2));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export interface Checked {
  question: Question;
  checks: { name: string; passed: boolean; detail?: string }[];
}

/**
 * Deterministic validation for imported and generated questions (AI_SYSTEM §6, checks 1, 2, 3, 7, 8):
 * structure, source support, answer support in the source, numeric consistency, item heuristics.
 * Duplicates are removed separately by dedupe().
 */
export function validateQuestion(q: Question, sourceText: string, extractionQuality = 1): Checked {
  const checks: Checked["checks"] = [];
  const structure = validateStructure(q);
  checks.push({ name: "schema", passed: structure.errors.length === 0, detail: structure.errors.join("; ") || undefined });
  const notes: string[] = [...structure.errors, ...structure.warnings, ...structure.infos];

  let status = structure.status;
  if (q.origin === "generated" || q.origin === "extracted") {
    const quote = q.sources[0]?.quote ?? "";
    const support = quote ? quoteSupport(quote, sourceText) : 0;
    const okSource = support >= 0.9;
    checks.push({ name: "source", passed: okSource, detail: `${Math.round(support * 100)}% of the quoted text found` });
    if (!okSource) notes.push("the quoted source text could not be found in the document");

    if (q.origin === "generated") {
      // the key itself must be supported by the quote
      const key = q.answer.numeric ? String(q.answer.numeric.value) : stripMd(correctAnswerText(q));
      const keySupported = q.type === "true_false" || key.split(/,\s*/).every((k) => norm(quote).includes(norm(k)) || numberIn(quote, q.answer.numeric?.value));
      checks.push({ name: "answer_in_source", passed: keySupported });
      if (!keySupported) notes.push("the answer is not stated in the quoted source");
      if (!okSource || !keySupported) status = status === "failed_validation" ? status : "low_confidence";
    } else if (!okSource && status === "validated") status = "needs_review";
  }
  if (q.requiresExternalKnowledge && status === "validated") {
    status = "needs_review";
    notes.push("needs knowledge from outside the material");
  }
  if (extractionQuality < 0.6 && status === "validated") {
    status = "needs_review";
    notes.push("the source page was hard to read");
  }
  checks.push({ name: "heuristics", passed: structure.warnings.length === 0, detail: structure.warnings.join("; ") || undefined });
  return { question: { ...q, validationStatus: status, validationNotes: notes, confidence: confidenceOf(checks) }, checks };
}

function confidenceOf(checks: Checked["checks"]): number {
  const w: Record<string, number> = { schema: 0.35, source: 0.3, answer_in_source: 0.25, heuristics: 0.1, blind: 0.3 };
  let total = 0;
  let got = 0;
  for (const c of checks) {
    const wt = w[c.name] ?? 0.1;
    total += wt;
    if (c.passed) got += wt;
  }
  return Math.round((got / total) * 100) / 100;
}

const stripMd = (s: string) => s.replace(/\$/g, "");
function numberIn(text: string, v: number | undefined): boolean {
  if (v === undefined) return false;
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].some((m) => Number(m[0].replace(/,/g, "")) === v);
}

/** Removes near-duplicates (same type, similar prompt and same key), keeping the better-validated one. */
export function dedupe(qs: Question[], existing: Question[] = []): { kept: Question[]; removed: number } {
  const rank: Record<string, number> = { validated: 0, needs_review: 1, low_confidence: 2, failed_validation: 3 };
  const sorted = [...qs].sort((a, b) => rank[a.validationStatus]! - rank[b.validationStatus]!);
  const kept: Question[] = [];
  let removed = 0;
  for (const q of sorted) {
    const key = norm(correctAnswerText(q));
    const dup = [...existing, ...kept].some((k) => similarity(k.prompt, q.prompt) >= 0.8 && (k.type === q.type || norm(correctAnswerText(k)) === key));
    if (dup) removed++;
    else kept.push(q);
  }
  return { kept, removed };
}
