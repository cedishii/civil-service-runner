import type { Chunk } from "./types";

export interface ParsedQuestion {
  number: number | null;
  stem: string;
  options: { letter: string; text: string }[];
  answerLetter: string | null;
  answerText: string | null; // for identification items ("Answer: photosynthesis")
  explanation: string;
  page: number;
  chunkId: string;
  chapterTitle: string;
  sectionTitle: string;
  raw: string;
}

const Q_START = /^\s*(?:Q(?:uestion)?\s*)?(\d{1,3})\s*[.)]\s+(.*)$/i;
const OPT = /^\s*\(?([a-eA-E])[.)]\s+(.*)$/;
const INLINE_OPTS = /\(?([a-dA-D])[.)]\s+(.+?)(?=\s+\(?[a-dA-D][.)]\s+|$)/g;
const ANSWER = /^\s*(?:answer|ans|sagot|correct answer|key)\s*[:.\-]\s*\(?([a-eA-E])?\)?[.)]?\s*(.*)$/i;
const EXPLAIN = /^\s*(?:explanation|rationale|paliwanag|solution)\s*[:.\-]\s*(.*)$/i;

/** Parses numbered questions with lettered options (and optional inline answers) from Q&A chunks. */
export function parseQuestions(chunks: Chunk[]): ParsedQuestion[] {
  const out: ParsedQuestion[] = [];
  for (const c of chunks.filter((x) => x.cls === "existing_qa")) {
    let cur: ParsedQuestion | null = null;
    let mode: "stem" | "option" | "explain" = "stem";
    const lines = c.text.split("\n");
    const pageOf = (i: number) => c.pageStart + Math.floor((i / Math.max(1, lines.length)) * (c.pageEnd - c.pageStart + 1));
    const push = () => {
      if (cur && cur.stem && (cur.options.length >= 2 || cur.answerText)) out.push(cur);
      cur = null;
    };
    lines.forEach((line, i) => {
      const t = line.trim();
      if (!t) return;
      const q = t.match(Q_START);
      const o = t.match(OPT);
      const a = t.match(ANSWER);
      const e = t.match(EXPLAIN);
      if (q && !(cur && mode === "option" && o)) {
        push();
        cur = { number: Number(q[1]), stem: q[2]!.trim(), options: [], answerLetter: null, answerText: null, explanation: "", page: pageOf(i), chunkId: c.id, chapterTitle: c.chapterTitle, sectionTitle: c.sectionTitle, raw: t };
        mode = "stem";
        // options written on the same line as the stem: "1. Capital? a) Cebu b) Manila"
        const firstOpt = cur.stem.search(/\s\(?[a-dA-D][.)]\s/);
        if (firstOpt > 0 && (cur.stem.match(/\(?[a-dA-D][.)]\s/g) ?? []).length >= 2) {
          const optsPart = cur.stem.slice(firstOpt + 1);
          cur.stem = cur.stem.slice(0, firstOpt).trim();
          for (const m of optsPart.matchAll(INLINE_OPTS)) cur.options.push({ letter: m[1]!.toLowerCase(), text: m[2]!.trim() });
          mode = "option";
        }
        return;
      }
      if (!cur) return;
      cur.raw += `\n${t}`;
      if (a) {
        cur.answerLetter = a[1]?.toLowerCase() ?? null;
        if (!a[1] && a[2]) cur.answerText = a[2].trim();
        mode = "explain";
        return;
      }
      if (e) {
        cur.explanation = e[1]!.trim();
        mode = "explain";
        return;
      }
      if (o && mode !== "explain") {
        // several options on one line: "a) x b) y c) z"
        const many = [...t.matchAll(INLINE_OPTS)];
        if (many.length >= 2) for (const m of many) cur.options.push({ letter: m[1]!.toLowerCase(), text: m[2]!.trim() });
        else cur.options.push({ letter: o[1]!.toLowerCase(), text: o[2]!.trim() });
        mode = "option";
        return;
      }
      // continuation line
      if (mode === "stem") cur.stem += ` ${t}`;
      else if (mode === "option" && cur.options.length) cur.options[cur.options.length - 1]!.text += ` ${t}`;
      else if (mode === "explain") cur.explanation += (cur.explanation ? " " : "") + t;
    });
    push();
  }
  return out;
}

/** Reads answer keys like "1. B", "1) b", "1-B", "1. B  2. C  3. A" from answer-key chunks. */
export function parseAnswerKey(chunks: Chunk[]): Map<number, string> {
  const key = new Map<number, string>();
  for (const c of chunks.filter((x) => x.cls === "answer_key")) {
    for (const m of c.text.matchAll(/(?:^|\s)(\d{1,3})\s*[.)\-:]?\s*\(?([a-eA-E])\)?(?=\s|$|[.,;])/g)) {
      const n = Number(m[1]);
      if (!key.has(n)) key.set(n, m[2]!.toLowerCase());
    }
  }
  return key;
}
