export type ExtractionMethod = "pdf_text" | "docx" | "pptx" | "text" | "ocr" | "none";

export interface Line {
  text: string;
  /** Font size in points (synthetic for DOCX/PPTX/Markdown headings). */
  size: number;
  bold?: boolean;
  /** Heading level when the format says so explicitly (DOCX h1–h3, Markdown #). */
  heading?: 1 | 2 | 3;
}

export interface Page {
  pageNo: number; // 1-based (slide number for PPTX, estimated page for DOCX)
  lines: Line[];
  text: string;
  quality: number; // 0..1
  method: ExtractionMethod;
}

export interface Section {
  id: string;
  title: string;
  level: 1 | 2 | 3;
  pageStart: number;
  pageEnd: number;
  /** Paragraph texts with their page numbers. */
  paragraphs: { text: string; page: number }[];
  children: Section[];
}

export type ChunkClass = "lesson" | "existing_qa" | "answer_key" | "noise";

export interface Chunk {
  id: string;
  chapterId: string;
  chapterTitle: string;
  sectionTitle: string;
  text: string;
  pageStart: number;
  pageEnd: number;
  tokens: number;
  cls: ChunkClass;
}

export const UNREADABLE_QUALITY = 0.6;
