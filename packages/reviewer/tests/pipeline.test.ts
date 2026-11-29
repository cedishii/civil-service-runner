import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { Document, HeadingLevel, Packer, Paragraph } from "docx";
import JSZip from "jszip";
import mammoth from "mammoth";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { isActive } from "@app/questions";
import { ImportError, processDocument, sniff, type LlmClient, type LlmQuestion, type ProcessDeps } from "../src";
import { parseAnswerKey, parseQuestions } from "../src/extract-qa";
import { findDefinitions, sentences } from "../src/generate";
import { chunkOutline, buildOutline, classifyChunk } from "../src/structure";
import { extractText } from "../src/extract/office";
import { quoteSupport } from "../src/validate";

const deps: ProcessDeps = { pdfjs: pdfjs as never, mammoth: mammoth as never, JSZip: JSZip as never, isNode: true };
const toAB = (u: Uint8Array) => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength) as ArrayBuffer;
const input = (data: ArrayBuffer, filename: string, mime = "") => ({ data, filename, mime, reviewerId: "rev1", reviewerTitle: "Biology", documentId: "doc1", random: () => 0.42, now: "2026-12-01T00:00:00.000Z" });

const LESSON: [string, string[]][] = [
  ["Chapter 1: The Cell", [
    "The cell is the basic unit of life. Every living organism is made of one or more cells.",
    "A nucleus is the membrane-bound organelle that contains the genetic material of the cell.",
    "A mitochondrion is the organelle that produces most of the chemical energy of the cell.",
    "The cell membrane is a thin layer that controls what enters and leaves the cell.",
    "The human body contains about 37 trillion cells working together.",
    "Energy from food is released inside the mitochondrion through cellular respiration.",
  ]],
  ["Chapter 2: Photosynthesis", [
    "Photosynthesis is the process by which green plants make food from sunlight, water and carbon dioxide.",
    "Chlorophyll is the green pigment that absorbs light energy in plant cells.",
    "A stoma is a small pore on a leaf that allows gases to enter and leave.",
    "Photosynthesis takes place mainly in the leaves, where chlorophyll is most abundant.",
    "About 70 percent of the oxygen in the atmosphere comes from marine plants and algae.",
  ]],
];

async function lessonPdf(): Promise<ArrayBuffer> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (const [title, paras] of LESSON) {
    const page = doc.addPage([595, 842]);
    let y = 780;
    page.drawText(title, { x: 50, y, size: 20, font: bold });
    y -= 40;
    for (const p of paras) {
      // wrap at ~85 chars to produce multi-line paragraphs
      const words = p.split(" ");
      let line = "";
      for (const w of words) {
        if ((line + " " + w).length > 85) {
          page.drawText(line, { x: 50, y, size: 11, font });
          y -= 16;
          line = w;
        } else line = line ? `${line} ${w}` : w;
      }
      page.drawText(line, { x: 50, y, size: 11, font });
      y -= 26;
    }
  }
  return toAB(await doc.save());
}

async function reviewerDocx(): Promise<ArrayBuffer> {
  const p = (text: string, heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel]) => new Paragraph({ text, heading });
  const doc = new Document({
    sections: [{
      children: [
        p("General Information Reviewer", HeadingLevel.HEADING_1),
        p("1. What is the supreme law of the Philippines?"),
        p("a) Civil Code"), p("b) The Constitution"), p("c) Revised Penal Code"), p("d) Local Government Code"),
        p("2. Which branch of government makes laws?"),
        p("a) Executive"), p("b) Judicial"), p("c) Legislative"), p("d) Constitutional Commissions"),
        p("3. How many years is the term of the President?"),
        p("a) 4"), p("b) 5"), p("c) 6"), p("d) 7"),
        p("Answer: C"),
        p("Explanation: The President serves a single term of six years."),
        p("Answer Key", HeadingLevel.HEADING_2),
        p("1. B"), p("2. C"), p("3. C"),
      ],
    }],
  });
  return toAB(new Uint8Array(await Packer.toBuffer(doc)));
}

async function pptx(): Promise<ArrayBuffer> {
  const zip = new JSZip();
  const slide = (title: string, body: string[]) =>
    `<p:sld xmlns:p="x" xmlns:a="y"><p:cSld><p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:txBody></p:sp><p:sp><p:txBody>${body.map((b) => `<a:p><a:r><a:t>${b}</a:t></a:r></a:p>`).join("")}</p:txBody></p:sp></p:spTree></p:cSld></p:sld>`;
  zip.file("[Content_Types].xml", "<Types/>");
  zip.file("ppt/slides/slide1.xml", slide("Networking Basics", ["A router is a device that forwards data packets between computer networks.", "A switch is a device that connects devices within the same local network."]));
  zip.file("ppt/slides/slide2.xml", slide("Addresses", ["An IP address is a numeric label assigned to each device on a network.", "IPv4 addresses are 32 bits long."]));
  return toAB(await zip.generateAsync({ type: "uint8array" }));
}

describe("file validation", () => {
  it("detects types by content, not extension, and rejects unsupported files", async () => {
    expect(sniff(await lessonPdf(), "notes.docx")).toBe("pdf");
    expect(() => sniff(toAB(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0])), "old.doc")).toThrow(ImportError);
    expect(() => sniff(toAB(new Uint8Array([1, 2, 0, 4, 5])), "x.bin")).toThrow(/Unsupported/);
    expect(sniff(toAB(new TextEncoder().encode("# Notes\nHello")), "a.md")).toBe("text");
  });
  it("rejects empty and broken PDFs with a clear message", async () => {
    await expect(processDocument(input(new ArrayBuffer(0), "a.pdf"), deps)).rejects.toThrow(/empty/);
    const broken = toAB(new TextEncoder().encode("%PDF-1.7\nthis is not really a pdf"));
    await expect(processDocument(input(broken, "b.pdf"), deps)).rejects.toThrow(/could not be opened|No readable text/);
  });
});

describe("Scenario B: lesson PDF to generated questions", () => {
  it("finds both chapters, generates source-cited questions, and validates them", async () => {
    const r = await processDocument(input(await lessonPdf(), "biology.pdf", "application/pdf"), deps);
    expect(r.kind).toBe("pdf");
    expect(r.outline.map((c) => c.title)).toEqual(["Chapter 1: The Cell", "Chapter 2: Photosynthesis"]);
    expect(r.report.unreadablePages).toEqual([]);
    expect(r.questions.length).toBeGreaterThanOrEqual(8);
    for (const q of r.questions) {
      expect(q.origin).toBe("generated");
      expect(q.sources[0]?.page).toBeGreaterThanOrEqual(1);
      expect(q.sources[0]?.quote?.length).toBeGreaterThan(10);
    }
    // the source page is right: chapter 2 questions cite page 2
    const photo = r.questions.filter((q) => q.topicPath.join(" ").includes("Photosynthesis"));
    expect(photo.length).toBeGreaterThan(0);
    for (const q of photo) expect(q.sources[0]!.page).toBe(2);
    // a definition became a term question with the right key
    const nucleus = r.questions.find((q) => q.type === "mcq_single" && /genetic material/.test(q.prompt));
    expect(nucleus).toBeDefined();
    expect(nucleus!.choices!.find((c) => c.id === nucleus!.answer.choiceIds![0])!.text.toLowerCase()).toBe("nucleus");
    expect(r.report.validated).toBeGreaterThan(0);
    // generated items are never auto-approved
    expect(r.questions.every((q) => q.approvalStatus === "unreviewed")).toBe(true);
    expect(r.questions.some((q) => isActive(q, false))).toBe(false);
  });
});

describe("Scenario A: existing reviewer DOCX", () => {
  it("extracts questions word for word and reads inline answers and the answer key", async () => {
    const r = await processDocument(input(await reviewerDocx(), "reviewer.docx"), deps);
    expect(r.kind).toBe("docx");
    const ex = r.questions.filter((q) => q.origin === "extracted");
    expect(ex.length).toBe(3);
    const q1 = ex.find((q) => q.prompt.startsWith("What is the supreme law"))!;
    expect(q1.choices!.find((c) => c.id === q1.answer.choiceIds![0])!.text).toBe("The Constitution");
    const q3 = ex.find((q) => q.prompt.includes("term of the President"))!;
    expect(q3.answer.choiceIds).toEqual(["c"]);
    expect(q3.explanation).toMatch(/six years/);
    expect(ex.map((q) => q.validationStatus)).toEqual(["validated", "validated", "validated"]);
  });
});

describe("PPTX and Markdown", () => {
  it("reads slides as pages with titles as sections", async () => {
    const r = await processDocument(input(await pptx(), "net.pptx"), deps);
    expect(r.kind).toBe("pptx");
    expect(r.pages).toHaveLength(2);
    expect(r.questions.some((q) => /forwards data packets/.test(q.prompt) || /forwards data packets/.test(q.sources[0]?.quote ?? ""))).toBe(true);
  });
  it("reads Markdown headings", async () => {
    const md = "# Economics\n\n## Basics\n\nInflation is a general increase in the prices of goods and services over time.\n\nDeflation is a general decrease in the prices of goods and services.\n\nScarcity is the condition of having unlimited wants but limited resources.\n";
    const r = await processDocument(input(toAB(new TextEncoder().encode(md)), "econ.md"), deps);
    expect(r.outline[0]!.title).toBe("Economics");
    expect(r.questions.length).toBeGreaterThan(0);
  });
});

describe("Scenario C and building blocks", () => {
  it("classifies lesson, question and answer-key chunks", () => {
    expect(classifyChunk("1. What is X?\na) one\nb) two\nc) three\nd) four")).toBe("existing_qa");
    expect(classifyChunk("Answer Key\n1. B\n2. C\n3. A\n4. D")).toBe("answer_key");
    expect(classifyChunk("The cell is the basic unit of life. It has many parts that work together.")).toBe("lesson");
  });
  it("parses inline options and keys like 1-B", () => {
    const pages = extractText("# Quiz\n\n1. Capital of Japan? a) Seoul b) Tokyo c) Beijing\n\n2. Largest planet?\na) Mars\nb) Jupiter\nc) Venus\n\n# Key\n\nAnswer Key\n1-B\n2-B\n");
    const chunks = chunkOutline(buildOutline(pages));
    const qs = parseQuestions(chunks);
    expect(qs).toHaveLength(2);
    expect(qs[0]!.options.map((o) => o.text)).toEqual(["Seoul", "Tokyo", "Beijing"]);
    expect(parseAnswerKey(chunks).get(1)).toBe("b");
  });
  it("finds definitions in English and Filipino, and splits sentences around abbreviations", () => {
    const pages = extractText("# Civics\n\nDemocracy is a system of government in which power belongs to the people.\n\nAng saligang batas ay ang pinakamataas na batas ng isang bansa.\n\nIt is important to vote.");
    const defs = findDefinitions(chunkOutline(buildOutline(pages)));
    expect(defs.map((d) => d.term.toLowerCase())).toEqual(expect.arrayContaining(["democracy", "saligang batas"]));
    expect(sentences("Dr. Rizal wrote novels, e.g. Noli Me Tangere. It was published in 1887.")).toHaveLength(2);
  });
  it("measures how much of a quote is found in the source", () => {
    expect(quoteSupport("the basic unit of life", "The cell is the basic unit of life.")).toBe(1);
    expect(quoteSupport("completely unrelated words here", "The cell is the basic unit of life.")).toBeLessThan(0.5);
  });
  it("uses an AI client when available, blind-verifies, and lowers confidence when the verifier disagrees", async () => {
    const fake: LlmClient = {
      name: "fake",
      async generate({ text }) {
        return [
          { type: "mcq_single", prompt: "What is the basic unit of life?", choices: ["Atom", "Cell", "Organ"], correct_index: 1, explanation: "The cell is the basic unit of life.", quote: "The cell is the basic unit of life.", difficulty: 2 },
          { type: "mcq_single", prompt: "Wrong-key question?", choices: ["Atom", "Cell", "Organ"], correct_index: 0, explanation: "x", quote: "The cell is the basic unit of life.", difficulty: 2 },
        ].filter(() => text.includes("basic unit")) as LlmQuestion[];
      },
      async verify({ prompt }) {
        return { answer: prompt.startsWith("Wrong") ? "Cell" : "Cell", ambiguous: false, explanation_consistent: true };
      },
    };
    const r = await processDocument(input(await lessonPdf(), "bio.pdf"), { ...deps, llm: fake });
    const good = r.questions.find((q) => q.prompt === "What is the basic unit of life?")!;
    const bad = r.questions.find((q) => q.prompt === "Wrong-key question?")!;
    expect(good.validationStatus).toBe("validated");
    expect(bad.validationStatus).toBe("low_confidence");
    expect(bad.validationNotes!.join(" ")).toMatch(/independent check/i);
  });
  it("falls back to the built-in generator when the AI service fails, and says so", async () => {
    const failing: LlmClient = { name: "down", generate: async () => { throw new Error("503"); }, verify: async () => ({ answer: "", ambiguous: false, explanation_consistent: true }) };
    const r = await processDocument(input(await lessonPdf(), "bio.pdf"), { ...deps, llm: failing });
    expect(r.questions.length).toBeGreaterThan(0);
    expect(r.report.notes.join(" ")).toMatch(/AI generation failed/);
  });
});
