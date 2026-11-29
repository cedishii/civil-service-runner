import type { Chunk, ChunkClass, Line, Page, Section } from "./types";

const CHAPTER_RE = /^(chapter|lesson|module|unit|part|kabanata|aralin|yunit)\s+([0-9ivxlc]+|[a-z]+)\b[.:\-–]?\s*(.*)$/i;
const NUMBERED_RE = /^(\d{1,2})(\.\d{1,2}){0,2}\.?\s+[A-Z\p{Lu}][^.!?]{2,80}$/u;
const TOC_RE = /\.{4,}\s*\d+$|^\s*(table of contents|contents|talaan ng nilalaman)\s*$/i;

/** Median body font size, weighted by characters. */
export function bodySize(pages: Page[]): number {
  const counts = new Map<number, number>();
  for (const p of pages) for (const l of p.lines) counts.set(l.size, (counts.get(l.size) ?? 0) + l.text.length);
  let best = 11;
  let max = -1;
  for (const [size, n] of counts) if (n > max) [best, max] = [size, n];
  return best;
}

/** Heading level for a line, or null if it is body text. */
export function headingLevel(l: Line, body: number): 1 | 2 | 3 | null {
  if (l.heading) return l.heading;
  const t = l.text.trim();
  if (t.length < 3 || t.length > 110 || TOC_RE.test(t)) return null;
  if (/[.,;]$/.test(t) && !CHAPTER_RE.test(t)) return null;
  if (/^\(?[a-dA-D][.)]\s/.test(t) || /^\d+[.)]\s.*\?$/.test(t)) return null; // answer options and numbered questions
  if (CHAPTER_RE.test(t)) return 1;
  const ratio = l.size / body;
  if (ratio >= 1.6) return 1;
  if (ratio >= 1.25) return NUMBERED_RE.test(t) && /^\d+\.\d+/.test(t) ? 2 : ratio >= 1.4 ? 1 : 2;
  if ((l.bold || ratio >= 1.1) && t.length <= 70 && !/[.!?]$/.test(t)) {
    if (/^\d+\.\d+\.\d+/.test(t)) return 3;
    if (/^\d+\.\d+/.test(t)) return 2;
    return 3;
  }
  if (t === t.toUpperCase() && /\p{Lu}{3}/u.test(t) && t.length <= 60 && t.split(" ").length <= 8) return 2;
  return null;
}

/**
 * Builds a chapter/section outline from heading-like lines. If the document has no headings at all,
 * it falls back to parts of ~10 pages so processing still works per part.
 */
export function buildOutline(pages: Page[]): Section[] {
  const body = bodySize(pages);
  const chapters: Section[] = [];
  let chapter: Section | null = null;
  let section: Section | null = null;
  let n = 0;
  let para: { text: string; page: number } | null = null;
  const newSection = (title: string, level: 1 | 2 | 3, page: number): Section => ({ id: `s${++n}`, title, level, pageStart: page, pageEnd: page, paragraphs: [], children: [] });
  const target = () => section ?? chapter;
  const flushPara = () => {
    if (!para) return;
    let t = target();
    if (!t) {
      chapter = newSection("Introduction", 1, para.page);
      chapters.push(chapter);
      t = chapter;
    }
    t.paragraphs.push(para);
    t.pageEnd = Math.max(t.pageEnd, para.page);
    if (chapter && t !== chapter) chapter.pageEnd = Math.max(chapter.pageEnd, para.page);
    para = null;
  };

  // detect whether the document uses any level-1 headings; if not, promote level-2 to chapters
  const levels = pages.flatMap((p) => p.lines.map((l) => headingLevel(l, body))).filter((x) => x !== null);
  const promote = !levels.includes(1) && levels.includes(2);

  for (const p of pages) {
    for (const l of p.lines) {
      const t = l.text.trim();
      if (TOC_RE.test(t) || /^\d{1,4}$/.test(t)) continue; // TOC lines and bare page numbers
      let lvl = headingLevel(l, body);
      if (lvl && promote) lvl = (lvl - 1 || 1) as 1 | 2;
      if (lvl === 1) {
        flushPara();
        chapter = newSection(t, 1, p.pageNo);
        chapters.push(chapter);
        section = null;
        continue;
      }
      if (lvl === 2 || lvl === 3) {
        flushPara();
        if (!chapter) {
          chapter = newSection(lvl === 2 ? t : "Introduction", 1, p.pageNo);
          chapters.push(chapter);
          if (lvl === 2) continue;
        }
        section = newSection(t, lvl, p.pageNo);
        chapter.children.push(section);
        continue;
      }
      // paragraph assembly: a line that ends a sentence, or a list/option/table line, closes the paragraph
      // note: no \b after "1." or "a)": there is no word boundary between punctuation and a space
      const standalone = /^(\(?[a-eA-E][.)]\s|\d{1,3}[.)]\s|\d{1,3}\s*[-.)]\s*[a-eA-E]\b|[-•*]\s|Q\d|(answer|ans|sagot|explanation|key)\b)/i.test(t) || t.includes(" | ");
      if (standalone) flushPara();
      if (para && para.page === p.pageNo) para.text += ` ${t}`;
      else {
        flushPara();
        para = { text: t, page: p.pageNo };
      }
      if (standalone || /[.!?:"”)]$/.test(t)) flushPara();
    }
    flushPara();
  }
  flushPara();

  const real = chapters.filter((c) => c.paragraphs.length || c.children.some((s) => s.paragraphs.length));
  if (real.length <= 1 && pages.length > 15) return pagesAsParts(pages, real[0]);
  return real;
}

function pagesAsParts(pages: Page[], only?: Section): Section[] {
  const paras = only ? [...only.paragraphs, ...only.children.flatMap((c) => c.paragraphs)] : pages.map((p) => ({ text: p.text, page: p.pageNo }));
  const parts: Section[] = [];
  const size = 10;
  for (let start = 1; start <= pages.length; start += size) {
    const end = Math.min(pages.length, start + size - 1);
    const ps = paras.filter((x) => x.page >= start && x.page <= end);
    if (ps.length) parts.push({ id: `part${start}`, title: `Pages ${start}–${end}`, level: 1, pageStart: start, pageEnd: end, paragraphs: ps, children: [] });
  }
  return parts;
}

export const estimateTokens = (s: string) => Math.ceil(s.split(/\s+/).filter(Boolean).length * 1.35);

const DEFINITION_LEAD = /\b(is defined as|refers to|is called|is known as|means)\b|:$/i;
const FORMULA_LINE = /[=≤≥<>±√∑∫^]|\\frac/;

/**
 * Context-aware chunks per section: never split a definition from the sentence after it,
 * keep table rows together, attach formulas to the paragraph that introduces them.
 */
export function chunkOutline(chapters: Section[], maxTokens = 900): Chunk[] {
  const chunks: Chunk[] = [];
  let n = 0;
  const emit = (chapter: Section, sectionTitle: string, paras: { text: string; page: number }[]) => {
    if (!paras.length) return;
    const text = paras.map((p) => p.text).join("\n");
    chunks.push({
      id: `c${++n}`,
      chapterId: chapter.id,
      chapterTitle: chapter.title,
      sectionTitle,
      text,
      pageStart: Math.min(...paras.map((p) => p.page)),
      pageEnd: Math.max(...paras.map((p) => p.page)),
      tokens: estimateTokens(text),
      cls: "lesson",
    });
  };
  for (const ch of chapters) {
    const groups: [string, { text: string; page: number }[]][] = [[ch.title, ch.paragraphs], ...ch.children.map((s) => [s.title, s.paragraphs] as [string, { text: string; page: number }[]])];
    for (const [title, paras] of groups) {
      let cur: { text: string; page: number }[] = [];
      let tokens = 0;
      for (let i = 0; i < paras.length; i++) {
        const p = paras[i]!;
        const t = estimateTokens(p.text);
        const prev = cur[cur.length - 1];
        const glued = prev && (DEFINITION_LEAD.test(prev.text) || FORMULA_LINE.test(p.text) || (prev.text.includes(" | ") && p.text.includes(" | ")));
        if (tokens + t > maxTokens && cur.length && !glued) {
          emit(ch, title, cur);
          cur = [];
          tokens = 0;
        }
        cur.push(p);
        tokens += t;
      }
      emit(ch, title, cur);
    }
  }
  for (const c of chunks) c.cls = classifyChunk(c.text, c.sectionTitle);
  return chunks;
}

// options at line starts or inline after a stem ("Capital? a) Seoul b) Tokyo")
const OPTION_RE = /(^|\n|\s)\(?[a-eA-E][.)]\s+\S/g;
const QNUM_RE = /(^|\n)\s*\d{1,3}[.)]\s+\S/g;
const KEY_LINE_RE = /^\s*\d{1,3}\s*[.)\-:]?\s*\(?[a-dA-D]\)?\s*$/;

export function classifyChunk(text: string, title = ""): ChunkClass {
  const lines = text.split("\n");
  const options = (text.match(OPTION_RE) ?? []).length;
  const qnums = (text.match(QNUM_RE) ?? []).length;
  const keyLines = lines.filter((l) => KEY_LINE_RE.test(l) || /^\s*(\d{1,3}\s*[.)\-:]?\s*[a-dA-D]\s*){3,}$/.test(l)).length;
  if (/answer key|susi sa pagwawasto|key to correction|answers/i.test(`${title}
${text}`) && keyLines >= 1) return "answer_key";
  if (keyLines >= 3 && keyLines >= lines.length * 0.6) return "answer_key";
  if (options >= 3 && qnums >= 1 && options >= qnums * 2) return "existing_qa";
  if (text.replace(/\s/g, "").length < 40) return "noise";
  const tocLike = lines.filter((l) => /\.{4,}\s*\d+$/.test(l) || /\s\d{1,4}$/.test(l.trim())).length;
  if (tocLike >= Math.max(3, lines.length * 0.6)) return "noise";
  return "lesson";
}
