import type { Question } from "@app/contracts";
import { extractDocx, extractPptx, extractText, type JSZipLike, type MammothLike } from "./extract/office";
import { extractPdf, type PdfJsLike } from "./extract/pdf";
import { textQuality } from "./extract/quality";
import { parseAnswerKey, parseQuestions, type ParsedQuestion } from "./extract-qa";
import { findDefinitions, generateLocal } from "./generate";
import { fromLlm, type LlmClient } from "./llm";
import { buildOutline, chunkOutline } from "./structure";
import { UNREADABLE_QUALITY, type Chunk, type Page, type Section } from "./types";
import { dedupe, validateQuestion } from "./validate";

export type FileKind = "pdf" | "docx" | "pptx" | "text" | "image";

export interface ProcessDeps {
  pdfjs?: PdfJsLike;
  mammoth?: MammothLike;
  JSZip?: JSZipLike;
  /** OCR an image file (browser: Tesseract.js). */
  ocrImage?: (data: ArrayBuffer, mime: string) => Promise<{ text: string; confidence: number }>;
  /** OCR one rendered page of a scanned PDF. */
  ocrPdfPage?: (data: ArrayBuffer, pageNo: number) => Promise<{ text: string; confidence: number }>;
  llm?: LlmClient;
  /** Independently re-check each AI question (costs one request per question). Default true. */
  verify?: boolean;
  isNode?: boolean;
}

export interface ProcessInput {
  data: ArrayBuffer;
  filename: string;
  mime: string;
  reviewerId: string;
  reviewerTitle: string;
  documentId: string;
  questionsPerChapter?: number;
  existing?: Question[];
  random?: () => number;
  now?: string;
  /** Only process these chapter titles (retry of failed chapters). */
  onlyChapters?: string[];
}

export interface Progress {
  stage: "validating" | "extracting" | "ocr" | "outlining" | "chapter" | "finishing";
  message: string;
  done: number;
  total: number;
}

export interface ChapterResult {
  title: string;
  status: "completed" | "failed" | "needs_review";
  questions: number;
  error?: string;
}

export interface ProcessResult {
  kind: FileKind;
  pages: Page[];
  outline: Section[];
  chunks: Chunk[];
  questions: Question[];
  report: {
    chapters: ChapterResult[];
    unreadablePages: number[];
    extractedQuestions: number;
    generatedQuestions: number;
    validated: number;
    needsReview: number;
    failed: number;
    duplicatesRemoved: number;
    method: string;
    notes: string[];
  };
}

export const MAX_BYTES = 100 * 1024 * 1024;

export class ImportError extends Error {}

/** Detects the real file type from its first bytes (never trusts the extension alone). */
export function sniff(data: ArrayBuffer, filename: string): FileKind {
  const b = new Uint8Array(data.slice(0, 8));
  const ascii = String.fromCharCode(...b);
  if (ascii.startsWith("%PDF")) return "pdf";
  if (b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04) {
    if (/\.pptx$/i.test(filename)) return "pptx";
    if (/\.docx$/i.test(filename)) return "docx";
    throw new ImportError("This ZIP-based file is not a .docx or .pptx document.");
  }
  if (b[0] === 0x89 && ascii.slice(1, 4) === "PNG") return "image";
  if (b[0] === 0xff && b[1] === 0xd8) return "image";
  if (ascii.startsWith("RIFF") || ascii.startsWith("GIF8")) return "image";
  if (b[0] === 0xd0 && b[1] === 0xcf) throw new ImportError("Old .doc/.ppt files are not supported. Save it as .docx or .pptx (or PDF) and import again.");
  // text: must decode as UTF-8 without NUL bytes
  const sample = new Uint8Array(data.slice(0, 4096));
  if (sample.includes(0)) throw new ImportError("Unsupported file type. Supported: PDF, DOCX, PPTX, TXT/Markdown, PNG/JPG images.");
  return "text";
}

export async function processDocument(input: ProcessInput, deps: ProcessDeps, onProgress: (p: Progress) => void = () => {}): Promise<ProcessResult> {
  const now = input.now ?? new Date().toISOString();
  const random = input.random ?? Math.random;
  const perChapter = input.questionsPerChapter ?? 20;
  const notes: string[] = [];

  onProgress({ stage: "validating", message: "Checking the file", done: 0, total: 1 });
  if (input.data.byteLength === 0) throw new ImportError("The file is empty.");
  if (input.data.byteLength > MAX_BYTES) throw new ImportError(`The file is ${(input.data.byteLength / 1048576).toFixed(0)} MB; the limit is 100 MB.`);
  const kind = sniff(input.data, input.filename);

  onProgress({ stage: "extracting", message: "Reading text", done: 0, total: 1 });
  let pages: Page[];
  switch (kind) {
    case "pdf":
      if (!deps.pdfjs) throw new ImportError("PDF support is not available here.");
      pages = await extractPdf(input.data, deps.pdfjs);
      break;
    case "docx":
      if (!deps.mammoth) throw new ImportError("DOCX support is not available here.");
      pages = await extractDocx(input.data, deps.mammoth, deps.isNode);
      break;
    case "pptx":
      if (!deps.JSZip) throw new ImportError("PPTX support is not available here.");
      pages = await extractPptx(input.data, deps.JSZip);
      break;
    case "image": {
      if (!deps.ocrImage) throw new ImportError("Image text recognition (OCR) is not available here.");
      onProgress({ stage: "ocr", message: "Recognising text in the image", done: 0, total: 1 });
      const r = await deps.ocrImage(input.data, input.mime);
      const q = Math.min(textQuality(r.text), r.confidence / 100);
      pages = extractText(r.text).map((p) => ({ ...p, method: "ocr", quality: q }));
      if (!pages.length) pages = [{ pageNo: 1, lines: [], text: "", quality: 0, method: "ocr" }];
      notes.push(`Text was recognised by OCR (confidence ${Math.round(r.confidence)}%). Check questions against the image.`);
      break;
    }
    default:
      pages = extractText(new TextDecoder("utf-8").decode(input.data));
  }

  // OCR for scanned PDF pages
  const weak = pages.filter((p) => p.quality < UNREADABLE_QUALITY);
  if (kind === "pdf" && weak.length && deps.ocrPdfPage) {
    for (const [i, p] of weak.entries()) {
      onProgress({ stage: "ocr", message: `Recognising scanned page ${p.pageNo}`, done: i, total: weak.length });
      try {
        const r = await deps.ocrPdfPage(input.data, p.pageNo);
        const q = Math.min(textQuality(r.text), r.confidence / 100);
        if (q > p.quality) {
          const lines = extractText(r.text).flatMap((x) => x.lines);
          Object.assign(p, { lines, text: r.text, quality: q, method: "ocr" as const });
        }
      } catch {
        /* keep the page as unreadable; it is reported below */
      }
    }
    if (weak.some((p) => p.method === "ocr")) notes.push("Some pages were scanned images and were read with OCR.");
  }
  const unreadablePages = pages.filter((p) => p.quality < UNREADABLE_QUALITY).map((p) => p.pageNo);
  if (unreadablePages.length === pages.length) {
    throw new ImportError(
      kind === "pdf" && !deps.ocrPdfPage
        ? "No readable text was found. This looks like a scanned PDF; text recognition for scanned pages is not available here."
        : "No readable text was found in this file.",
    );
  }

  onProgress({ stage: "outlining", message: "Finding chapters and sections", done: 0, total: 1 });
  const outline = buildOutline(pages);
  const chunks = chunkOutline(outline);
  const qualityByPage = new Map(pages.map((p) => [p.pageNo, p.quality]));

  // Scenario A/C: existing questions and answer keys
  const parsed = parseQuestions(chunks);
  const globalKey = parseAnswerKey(chunks);
  const keyByChapter = new Map<string, Map<number, string>>();
  for (const ch of outline) keyByChapter.set(ch.id, parseAnswerKey(chunks.filter((c) => c.chapterId === ch.id)));
  const defs = findDefinitions(chunks);

  const chapters: ChapterResult[] = [];
  const all: Question[] = [];
  let extracted = 0;
  let generated = 0;
  const targets = input.onlyChapters ? outline.filter((c) => input.onlyChapters!.includes(c.title)) : outline;

  for (const [i, ch] of targets.entries()) {
    onProgress({ stage: "chapter", message: `Chapter ${i + 1} of ${targets.length}: ${ch.title}`, done: i, total: targets.length });
    try {
      const chChunks = chunks.filter((c) => c.chapterId === ch.id);
      const chText = new Map(chChunks.map((c) => [c.id, c.text]));
      const qs: Question[] = [];
      // extracted questions keep their original wording
      const key = keyByChapter.get(ch.id)!.size ? keyByChapter.get(ch.id)! : globalKey;
      for (const p of parsed.filter((x) => chChunks.some((c) => c.id === x.chunkId))) {
        const q = fromParsed(p, key, input, now);
        const checked = validateQuestion(q, chText.get(p.chunkId) ?? "", qualityByPage.get(p.page) ?? 1).question;
        if (!checked.answer.choiceIds?.length && !checked.answer.textAccepted?.length) {
          checked.validationStatus = "needs_review";
          checked.validationNotes = ["No answer key was found for this question. Set the correct answer to use it."];
        }
        qs.push(checked);
        extracted++;
      }
      // generated questions from lesson text
      const lessonChunks = chChunks.filter((c) => c.cls === "lesson");
      if (lessonChunks.length) {
        let drafts: Question[] = [];
        if (deps.llm) {
          try {
            drafts = await generateWithLlm(deps.llm, lessonChunks, input, perChapter, now);
          } catch (e) {
            notes.push(`AI generation failed for "${ch.title}" (${(e as Error).message}); the built-in generator was used instead.`);
          }
        }
        if (!drafts.length) {
          drafts = generateLocal(lessonChunks, defs, { reviewerId: input.reviewerId, documentId: input.documentId, perChapter, random, now }, input.reviewerTitle).map((d) => ({
            ...d,
            validationStatus: "needs_review" as const,
            approvalStatus: "unreviewed" as const,
            version: 1,
            createdAt: now,
            updatedAt: now,
          }));
        }
        for (const d of drafts) {
          const srcChunk = d.sources[0]?.chunkId;
          let checked = validateQuestion(d, srcChunk ? (chText.get(srcChunk) ?? "") : lessonChunks.map((c) => c.text).join("\n"), qualityByPage.get(d.sources[0]?.page ?? 0) ?? 1).question;
          if (deps.llm && d.generation?.provider !== "local" && checked.validationStatus !== "failed_validation") {
            if (deps.verify === false) {
              // without an independent check an AI question is never auto-validated
              if (checked.validationStatus === "validated") checked = { ...checked, validationStatus: "needs_review", validationNotes: [...(checked.validationNotes ?? []), "Not independently checked (double-check is off)."] };
            } else checked = await blindVerify(deps.llm, checked, chText.get(srcChunk ?? "") ?? "");
          }
          qs.push(checked);
          generated++;
        }
      }
      const bad = qs.filter((q) => q.validationStatus === "failed_validation").length;
      chapters.push({ title: ch.title, status: qs.length && bad === qs.length ? "needs_review" : "completed", questions: qs.length });
      all.push(...qs);
    } catch (e) {
      chapters.push({ title: ch.title, status: "failed", questions: 0, error: (e as Error).message });
    }
    await new Promise((r) => setTimeout(r, 0)); // keep the UI responsive between chapters
  }

  onProgress({ stage: "finishing", message: "Removing duplicates", done: 1, total: 1 });
  const { kept, removed } = dedupe(all, input.existing ?? []);
  if (!kept.length) notes.push("No questions could be made from this document. It may have little definitional or factual text; you can still write questions yourself.");
  const method = [...new Set(pages.map((p) => p.method))].join(", ");
  return {
    kind,
    pages,
    outline,
    chunks,
    questions: kept,
    report: {
      chapters,
      unreadablePages,
      extractedQuestions: extracted,
      generatedQuestions: generated,
      validated: kept.filter((q) => q.validationStatus === "validated").length,
      needsReview: kept.filter((q) => q.validationStatus === "needs_review" || q.validationStatus === "low_confidence").length,
      failed: kept.filter((q) => q.validationStatus === "failed_validation").length,
      duplicatesRemoved: removed,
      method,
      notes,
    },
  };
}

function fromParsed(p: ParsedQuestion, key: Map<number, string>, input: ProcessInput, now: string): Question {
  const letter = p.answerLetter ?? (p.number !== null ? key.get(p.number) : undefined) ?? null;
  const topic = p.sectionTitle && p.sectionTitle !== p.chapterTitle ? p.sectionTitle : p.chapterTitle;
  const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60);
  const isTf = p.options.length === 2 && p.options.every((o) => /^(true|false|tama|mali)$/i.test(o.text));
  const id = `${input.documentId}-x${p.number ?? "n"}-${slug(p.stem).slice(0, 24)}`;
  const common = {
    id,
    reviewerId: input.reviewerId,
    topicId: `${input.reviewerId}-${slug(topic)}`,
    topicPath: [input.reviewerTitle, topic],
    difficulty: 2 as const,
    prompt: p.stem,
    explanation: p.explanation,
    origin: "extracted" as const,
    originLabel: "From your document (original wording)",
    sources: [{ documentId: input.documentId, chunkId: p.chunkId, page: p.page, section: topic, quote: p.raw.slice(0, 600) }],
    validationStatus: "validated" as const,
    approvalStatus: "unreviewed" as const,
    version: 1,
    createdAt: now,
    updatedAt: now,
  };
  if (!p.options.length && p.answerText) return { ...common, type: "identification", answer: { textAccepted: [p.answerText] } };
  const choices = p.options.map((o) => ({ id: o.letter, text: o.text }));
  return { ...common, type: isTf ? "true_false" : "mcq_single", choices, answer: { choiceIds: letter && choices.some((c) => c.id === letter) ? [letter] : [] } };
}

async function generateWithLlm(llm: LlmClient, chunks: Chunk[], input: ProcessInput, perChapter: number, now: string): Promise<Question[]> {
  const out: Question[] = [];
  const totalTokens = chunks.reduce((s, c) => s + c.tokens, 0) || 1;
  const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60);
  let n = 0;
  for (const c of chunks) {
    const want = Math.max(1, Math.round((c.tokens / totalTokens) * perChapter));
    const items = await llm.generate({ chapterTitle: c.chapterTitle, sectionTitle: c.sectionTitle, text: c.text, maxQuestions: want });
    const topic = c.sectionTitle && c.sectionTitle !== c.chapterTitle ? c.sectionTitle : c.chapterTitle;
    for (const it of items.slice(0, want)) {
      const q = fromLlm(
        it,
        { id: `${input.documentId}-ai${++n}`, reviewerId: input.reviewerId, topicId: `${input.reviewerId}-${slug(topic)}`, topicPath: [input.reviewerTitle, topic], sources: [{ documentId: input.documentId, chunkId: c.id, page: c.pageStart, section: topic }] },
        llm.name,
        now,
      );
      if (q) out.push(q);
    }
  }
  return out;
}

async function blindVerify(llm: LlmClient, q: Question, sourceText: string): Promise<Question> {
  try {
    const r = await llm.verify({ prompt: q.prompt, choices: q.choices?.map((c) => c.text), sourceText, explanation: q.explanation });
    const notes = [...(q.validationNotes ?? [])];
    const key = q.choices ? q.choices.find((c) => c.id === q.answer.choiceIds?.[0])?.text ?? "" : (q.answer.textAccepted?.[0] ?? String(q.answer.numeric?.value ?? ""));
    const agree = r.answer.trim().toLowerCase() === key.trim().toLowerCase() || (q.answer.numeric && Number(r.answer) === q.answer.numeric.value);
    let status = q.validationStatus;
    if (!agree) {
      status = "low_confidence";
      notes.push(`An independent check answered "${r.answer}", not the key.`);
    }
    if (r.ambiguous) {
      status = "low_confidence";
      notes.push("An independent check found more than one defensible answer.");
    }
    if (!r.explanation_consistent && status === "validated") {
      status = "needs_review";
      notes.push("The explanation may not match the answer.");
    }
    return { ...q, validationStatus: status, validationNotes: notes };
  } catch (e) {
    return { ...q, validationStatus: q.validationStatus === "validated" ? "needs_review" : q.validationStatus, validationNotes: [...(q.validationNotes ?? []), `Independent check unavailable (${(e as Error).message}).`] };
  }
}
