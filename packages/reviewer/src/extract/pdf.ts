import type { Line, Page } from "../types";
import { textQuality } from "./quality";

/** Minimal shape of the PDF.js API we use, so Node (legacy build) and browsers can both inject it. */
export interface PdfJsLike {
  getDocument(src: { data: Uint8Array; disableFontFace?: boolean; useSystemFonts?: boolean; isEvalSupported?: boolean }): { promise: Promise<PdfDocLike> };
}
interface PdfDocLike {
  numPages: number;
  getPage(n: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
  destroy?: () => Promise<void>;
}
interface TextItem {
  str: string;
  transform: number[];
  fontName?: string;
  hasEOL?: boolean;
}

export class EncryptedPdfError extends Error {}

/** Reads the text layer of every page, grouped into lines with font sizes. */
export async function extractPdf(data: ArrayBuffer, pdfjs: PdfJsLike, maxPages = 1500): Promise<Page[]> {
  let doc: PdfDocLike;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false }).promise;
  } catch (e) {
    const msg = String((e as Error)?.message ?? e);
    if (/password|encrypt/i.test(msg)) throw new EncryptedPdfError("This PDF is password-protected or encrypted. Remove the protection and import it again.");
    throw new Error(`This file could not be opened as a PDF (${msg.slice(0, 120)}).`);
  }
  if (doc.numPages > maxPages) throw new Error(`This PDF has ${doc.numPages} pages; the limit is ${maxPages}.`);
  const pages: Page[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    const items = (content.items as TextItem[]).filter((i) => typeof i.str === "string");
    const lines = groupLines(items);
    const text = lines.map((l) => l.text).join("\n");
    pages.push({ pageNo: n, lines, text, quality: textQuality(text), method: text.trim() ? "pdf_text" : "none" });
  }
  await doc.destroy?.();
  return pages;
}

function groupLines(items: TextItem[]): Line[] {
  const rows: { y: number; parts: { x: number; str: string; size: number; bold: boolean }[] }[] = [];
  for (const it of items) {
    if (!it.str.trim() && !it.hasEOL) continue;
    const [a = 0, b = 0, , , x = 0, y = 0] = it.transform;
    const size = Math.round(Math.hypot(a, b) * 10) / 10 || 10;
    const row = rows.find((r) => Math.abs(r.y - y) < Math.max(2, size * 0.4));
    const part = { x, str: it.str, size, bold: /bold|black|heavy/i.test(it.fontName ?? "") };
    if (row) row.parts.push(part);
    else rows.push({ y, parts: [part] });
  }
  rows.sort((p, q) => q.y - p.y); // top of page first
  return rows
    .map((r) => {
      r.parts.sort((p, q) => p.x - q.x);
      let text = "";
      for (const p of r.parts) text += text && !text.endsWith(" ") && !p.str.startsWith(" ") ? ` ${p.str}` : p.str;
      text = text.replace(/\s+/g, " ").trim();
      const size = Math.max(...r.parts.map((p) => p.size));
      return { text, size, bold: r.parts.every((p) => p.bold) || undefined };
    })
    .filter((l) => l.text.length > 0);
}
