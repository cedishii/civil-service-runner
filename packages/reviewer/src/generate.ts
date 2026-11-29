import type { Question, QuestionType } from "@app/contracts";
import type { Chunk } from "./types";

export interface Definition {
  term: string;
  definition: string; // starts lowercase ("a process by which…")
  sentence: string;
  chunk: Chunk;
}

const ABBREV = /\b(e\.g|i\.e|etc|vs|Mr|Mrs|Ms|Dr|Sr|Jr|St|No|Sec|Art|Gen|Gov|Sen|Rep|Atty|Engr|Prof|Inc|Co|Corp|R\.A|P\.D|E\.O|U\.S|Fig|Vol|pp|approx)\.$/i;
const PRONOUN_START = /^(it|this|that|these|those|they|he|she|we|you|i|there|here|which|what|who|one|each|such|ito|iyon|sila|siya)\b/i;

/** Sentence splitter that respects common abbreviations and decimals. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  const parts = text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+(?=[A-Z0-9"“(\p{Lu}])/u);
  for (const p of parts) {
    cur = cur ? `${cur} ${p}` : p;
    if (ABBREV.test(cur.trim())) continue;
    out.push(cur.trim());
    cur = "";
  }
  if (cur.trim()) out.push(cur.trim());
  return out.filter((s) => s.length >= 20 && s.length <= 400);
}

const DEF_PATTERNS: { re: RegExp; term: number; def: number; lowerDef?: boolean }[] = [
  // "Photosynthesis is the process by which…" / "A noun is a word that…"
  { re: /^(?:(?:An?|The)\s+)?([A-Z\p{Lu}][\p{L}\p{N}'’\- ]{1,48}?)\s+(?:is|are)\s+(?:defined as\s+|called\s+)?((?:an?|the)\s+.{12,260}?)[.]?$/u, term: 1, def: 2 },
  // "Inflation refers to a general rise…"
  { re: /^(?:(?:An?|The)\s+)?([A-Z\p{Lu}][\p{L}\p{N}'’\- ]{1,48}?)\s+(?:refers to|means|is defined as|pertains to)\s+(.{12,260}?)[.]?$/u, term: 1, def: 2 },
  // "Term – definition" or "Term: definition" (glossary lines)
  { re: /^([A-Z\p{Lu}][\p{L}\p{N}'’\- ]{1,40}?)\s*(?:[:–—]| - )\s*((?:an?|the|any|one)\s.{10,240}?)[.]?$/iu, term: 1, def: 2 },
  // Filipino: "Ang demokrasya ay isang uri ng pamahalaan…"
  { re: /^Ang\s+([\p{L}\p{N}'’\- ]{2,40}?)\s+ay\s+(.{12,260}?)[.]?$/u, term: 1, def: 2 },
  // "…, called/known as X." → definition first, term last
  { re: /^((?:An?|The)\s+.{12,200}?)\s+is (?:called|known as|termed)\s+(?:an?\s+|the\s+)?([\p{L}\p{N}'’\- ]{2,40}?)[.]?$/iu, term: 2, def: 1, lowerDef: true },
];

export function findDefinitions(chunks: Chunk[]): Definition[] {
  const defs: Definition[] = [];
  const seen = new Set<string>();
  for (const c of chunks.filter((x) => x.cls === "lesson")) {
    for (const s of sentences(c.text)) {
      if (PRONOUN_START.test(s) || s.includes("?")) continue;
      for (const p of DEF_PATTERNS) {
        const m = s.match(p.re);
        if (!m) continue;
        const term = m[p.term]!.trim().replace(/^(an?|the|ang)\s+/i, "");
        let def = m[p.def]!.trim().replace(/[.;,]+$/, "");
        const words = term.split(/\s+/);
        if (words.length > 6 || term.length < 3 || /\d{3,}/.test(term) || PRONOUN_START.test(term)) continue;
        if (/\b(is|are|was|were|has|have|will|can|may|should)\b/i.test(term)) continue;
        if (def.split(/\s+/).length < 4) continue;
        if (p.lowerDef) def = def[0]!.toLowerCase() + def.slice(1);
        const key = term.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        defs.push({ term: words.length <= 3 ? term : term, definition: def, sentence: s, chunk: c });
        break;
      }
    }
  }
  return defs;
}

export interface GenOptions {
  reviewerId: string;
  documentId: string;
  perChapter: number;
  random: () => number;
  now: string;
}

type Draft = Omit<Question, "validationStatus" | "approvalStatus" | "version" | "createdAt" | "updatedAt">;

const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60);

function base(c: Chunk, o: GenOptions, id: string, type: QuestionType, quote: string, reviewerTitle: string): Pick<Draft, "id" | "reviewerId" | "topicId" | "topicPath" | "type" | "origin" | "originLabel" | "sources" | "generation"> {
  const topic = c.sectionTitle && c.sectionTitle !== c.chapterTitle ? c.sectionTitle : c.chapterTitle;
  return {
    id,
    reviewerId: o.reviewerId,
    topicId: `${o.reviewerId}-${slug(c.chapterTitle)}${topic !== c.chapterTitle ? "--" + slug(topic) : ""}`,
    topicPath: topic !== c.chapterTitle ? [c.chapterTitle, topic] : [reviewerTitle, c.chapterTitle],
    type,
    origin: "generated",
    originLabel: "Generated from your document",
    sources: [{ documentId: o.documentId, chunkId: c.id, page: c.pageStart, section: c.sectionTitle || c.chapterTitle, quote }],
    generation: { provider: "local", model: "rules-v1", promptVersion: "rules.v1", createdAt: o.now },
  };
}

function shuffle<T>(arr: T[], random: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** Offline generator: definitions → term questions, defined terms and numbers → cloze, definitions → true/false. */
export function generateLocal(chunks: Chunk[], defs: Definition[], o: GenOptions, reviewerTitle: string): Draft[] {
  const out: Draft[] = [];
  const byChapter = new Map<string, Chunk[]>();
  for (const c of chunks.filter((x) => x.cls === "lesson")) byChapter.set(c.chapterId, [...(byChapter.get(c.chapterId) ?? []), c]);
  const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);
  let n = 0;
  const nextId = (kind: string) => `${o.documentId}-g${++n}-${kind}`;

  for (const [chapterId, cs] of byChapter) {
    const local: Draft[] = [];
    const chDefs = defs.filter((d) => d.chunk.chapterId === chapterId);
    const pool = defs.length >= 4 ? defs : chDefs;
    // 1. reverse term MCQ: "Which term means …?" with other terms as distractors (gate-friendly)
    for (const d of chDefs) {
      const others = shuffle(pool.filter((x) => x.term.toLowerCase() !== d.term.toLowerCase()), o.random);
      const sameChapterFirst = [...others.filter((x) => x.chunk.chapterId === chapterId), ...others.filter((x) => x.chunk.chapterId !== chapterId)];
      const distractors = sameChapterFirst.slice(0, 3).map((x) => x.term);
      if (distractors.length >= 2) {
        const choices = shuffle([d.term, ...distractors], o.random).map((t, i) => ({ id: String.fromCharCode(97 + i), text: t }));
        local.push({
          ...base(d.chunk, o, nextId("term"), "mcq_single", d.sentence, reviewerTitle),
          difficulty: 2,
          cognitiveLevel: "remember",
          prompt: `Which term refers to ${d.definition}?`,
          choices,
          answer: { choiceIds: [choices.find((c) => c.text === d.term)!.id] },
          explanation: `${cap(d.term)} is ${d.definition}. The other options are different concepts from the same material.`,
        });
      } else {
        // 2. not enough distractors: identification (typed)
        local.push({
          ...base(d.chunk, o, nextId("id"), "identification", d.sentence, reviewerTitle),
          difficulty: 3,
          cognitiveLevel: "remember",
          prompt: `What term refers to ${d.definition}?`,
          answer: { textAccepted: variants(d.term) },
          explanation: `The source defines ${d.term} as ${d.definition}.`,
        });
      }
    }
    // 3. true/false from definitions: half true, half with a swapped definition
    chDefs.forEach((d, i) => {
      const other = pool.find((x) => x !== d && x.term.toLowerCase() !== d.term.toLowerCase() && x.definition !== d.definition);
      const makeFalse = i % 2 === 1 && !!other;
      const statement = makeFalse ? `${cap(d.term)} is ${other!.definition}.` : `${cap(d.term)} is ${d.definition}.`;
      local.push({
        ...base(d.chunk, o, nextId("tf"), "true_false", d.sentence, reviewerTitle),
        difficulty: 1,
        cognitiveLevel: "understand",
        prompt: `True or false: ${statement}`,
        choices: [{ id: "t", text: "True" }, { id: "f", text: "False" }],
        answer: { choiceIds: [makeFalse ? "f" : "t"] },
        explanation: makeFalse ? `False. ${cap(d.term)} is ${d.definition}; the statement describes ${other!.term}.` : `True. ${d.sentence}`,
      });
    });
    // 4. cloze on defined terms used in other sentences
    const terms = pool.map((d) => d.term).sort((a, b) => b.length - a.length);
    const defSentences = new Set(defs.map((d) => d.sentence));
    for (const c of cs) {
      for (const s of sentences(c.text)) {
        if (defSentences.has(s) || s.split(/\s+/).length < 8 || s.split(/\s+/).length > 40) continue;
        const term = terms.find((t) => new RegExp(`\\b${escapeRe(t)}\\b`, "i").test(s));
        if (term) {
          const blanked = s.replace(new RegExp(`\\b${escapeRe(term)}\\b`, "i"), "_____");
          if (blanked.split("_____").length !== 2) continue;
          local.push({
            ...base(c, o, nextId("cloze"), "fill_blank", s, reviewerTitle),
            difficulty: 3,
            cognitiveLevel: "understand",
            prompt: `Fill in the blank: ${blanked}`,
            answer: { textAccepted: variants(term) },
            explanation: `From the material: "${s}"`,
          });
          continue;
        }
        // 5. numeric cloze: one distinctive number (year, percent, quantity) in a factual sentence
        const nums = [...s.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)(\s?%| percent)?(?![\d.,]*\d)/g)].filter((m) => !/^(19|20)?\d$/.test(m[1]!) || m[2]);
        if (nums.length === 1 && !/^\s*\d+[.)]/.test(s)) {
          const m = nums[0]!;
          const raw = m[1]!;
          const value = Number(raw.replace(/,/g, ""));
          if (!Number.isFinite(value)) continue;
          const isPct = !!m[2];
          const blanked = s.slice(0, m.index) + "_____" + (isPct ? "%" : "") + s.slice(m.index! + m[0].length);
          local.push({
            ...base(c, o, nextId("num"), "numeric", s, reviewerTitle),
            difficulty: 3,
            cognitiveLevel: "remember",
            prompt: `Fill in the number: ${blanked}`,
            answer: { numeric: { value } },
            explanation: `The material states: "${s}"`,
          });
        }
      }
    }
    // keep a balanced, capped set per chapter: term MCQs, then cloze, then numbers, then true/false
    const rank: Record<string, number> = { mcq_single: 0, identification: 1, fill_blank: 2, numeric: 3, true_false: 4 };
    const balanced = interleaveTypes(local.sort((a, b) => rank[a.type]! - rank[b.type]!));
    out.push(...balanced.slice(0, o.perChapter));
  }
  return out;
}

function interleaveTypes(items: Draft[]): Draft[] {
  const byType = new Map<string, Draft[]>();
  for (const d of items) byType.set(d.type, [...(byType.get(d.type) ?? []), d]);
  const out: Draft[] = [];
  while (out.length < items.length) for (const list of byType.values()) if (list.length) out.push(list.shift()!);
  return out;
}

export function variants(term: string): string[] {
  const t = term.trim();
  const v = new Set([t]);
  if (/s$/i.test(t)) v.add(t.replace(/s$/i, ""));
  else v.add(`${t}s`);
  return [...v];
}

export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
