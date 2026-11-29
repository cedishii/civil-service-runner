import type { Line, Page } from "../types";
import { textQuality } from "./quality";

const WORDS_PER_PAGE = 450;

/** Splits a flat list of lines into estimated pages (DOCX and plain text have no real pages). */
function paginate(lines: Line[], method: Page["method"]): Page[] {
  const pages: Page[] = [];
  let cur: Line[] = [];
  let words = 0;
  const flush = () => {
    if (!cur.length) return;
    const text = cur.map((l) => l.text).join("\n");
    pages.push({ pageNo: pages.length + 1, lines: cur, text, quality: textQuality(text), method });
    cur = [];
    words = 0;
  };
  for (const l of lines) {
    if (l.heading === 1 && words > WORDS_PER_PAGE * 0.5) flush(); // start chapters on a new page
    cur.push(l);
    words += l.text.split(/\s+/).length;
    if (words >= WORDS_PER_PAGE) flush();
  }
  flush();
  return pages;
}

export interface MammothLike {
  convertToHtml(input: { arrayBuffer: ArrayBuffer } | { buffer: Uint8Array }): Promise<{ value: string; messages: unknown[] }>;
}

/** DOCX via mammoth (XML only; macros are never executed). */
export async function extractDocx(data: ArrayBuffer, mammoth: MammothLike, isNode = false): Promise<Page[]> {
  const input = isNode ? { buffer: new Uint8Array(data) } : { arrayBuffer: data };
  const { value: html } = await mammoth.convertToHtml(input as { arrayBuffer: ArrayBuffer });
  return paginate(htmlToLines(html), "docx");
}

/** Converts mammoth's simple HTML into lines. Tables become " | "-joined rows. */
export function htmlToLines(html: string): Line[] {
  const lines: Line[] = [];
  const decode = (s: string) =>
    s
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, " ")
      .trim();
  const re = /<(h[1-6]|p|li|tr)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  let listIndex = 0;
  let lastTag = "";
  while ((m = re.exec(html))) {
    const tag = m[1]!.toLowerCase();
    if (tag !== "li") listIndex = 0;
    if (tag === "tr") {
      const cells = [...m[2]!.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => decode(c[1]!));
      if (cells.some(Boolean)) lines.push({ text: cells.join(" | "), size: 11 });
      continue;
    }
    const text = decode(m[2]!);
    if (!text) continue;
    if (tag.startsWith("h")) {
      const level = Math.min(3, Number(tag[1])) as 1 | 2 | 3;
      lines.push({ text, size: [0, 24, 18, 14][level]!, heading: level, bold: true });
    } else if (tag === "li") {
      // mammoth drops list numbering; restore it so numbered questions are recognised
      const numbered = /<ol\b[^>]*>(?:(?!<\/ol>)[\s\S])*$/i.test(html.slice(0, m.index));
      listIndex = lastTag === "li" ? listIndex + 1 : 1;
      lines.push({ text: numbered && !/^\d+[.)]/.test(text) ? `${listIndex}. ${text}` : text, size: 11 });
    } else lines.push({ text, size: /<strong>/.test(m[2]!) && text.length < 80 ? 12 : 11, bold: /^<strong>[\s\S]*<\/strong>$/.test(m[2]!.trim()) || undefined });
    lastTag = tag;
  }
  return lines;
}

export interface JSZipLike {
  loadAsync(data: ArrayBuffer | Uint8Array): Promise<{ files: Record<string, { async(type: "string"): Promise<string> }> }>;
}

/** PPTX: one page per slide; the first text run (the title placeholder) becomes a heading. */
export async function extractPptx(data: ArrayBuffer, JSZip: JSZipLike): Promise<Page[]> {
  const zip = await JSZip.loadAsync(data);
  const slides = Object.keys(zip.files)
    .filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f))
    .sort((a, b) => Number(a.match(/(\d+)\.xml$/)![1]) - Number(b.match(/(\d+)\.xml$/)![1]));
  const pages: Page[] = [];
  for (const [i, f] of slides.entries()) {
    const xml = await zip.files[f]!.async("string");
    const paras = [...xml.matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)].map((p) => [...p[0].matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((t) => t[1]).join("")).map((s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim()).filter(Boolean);
    const isTitle = /type="(title|ctrTitle)"/.test(xml);
    const lines: Line[] = paras.map((t, j) => (j === 0 && isTitle ? { text: t, size: 24, heading: 2 as const, bold: true } : { text: t, size: 14 }));
    const text = lines.map((l) => l.text).join("\n");
    // speaker notes, when present, carry much of the lesson
    const notesFile = `ppt/notesSlides/notesSlide${i + 1}.xml`;
    if (zip.files[notesFile]) {
      const nx = await zip.files[notesFile]!.async("string");
      const notes = [...nx.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((t) => t[1]).join(" ").trim();
      if (notes && !/^\d+$/.test(notes)) lines.push({ text: notes, size: 11 });
    }
    pages.push({ pageNo: i + 1, lines, text: lines.map((l) => l.text).join("\n") || text, quality: textQuality(lines.map((l) => l.text).join(" ")), method: "pptx" });
  }
  return pages;
}

/** Plain text and Markdown. "#" headings and "Chapter N" lines become headings. */
export function extractText(text: string): Page[] {
  const lines: Line[] = [];
  for (const raw of text.replace(/\r\n?/g, "\n").split("\n")) {
    const t = raw.trim();
    if (!t) continue;
    const md = t.match(/^(#{1,3})\s+(.+)$/);
    if (md) lines.push({ text: md[2]!.trim(), size: [0, 24, 18, 14][md[1]!.length]!, heading: md[1]!.length as 1 | 2 | 3, bold: true });
    else lines.push({ text: t.replace(/^\*\*(.+)\*\*$/, "$1"), size: 11 });
  }
  return paginate(lines, "text");
}
