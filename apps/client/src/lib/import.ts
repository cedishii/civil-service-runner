import * as pdfjs from "pdfjs-dist";
import pdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";
import JSZip from "jszip";
import type { ProcessDeps } from "@app/reviewer";
import type { Settings } from "./store";
import { aiClient } from "./ai";

pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type TesseractWorker = { recognize(img: Blob | HTMLCanvasElement): Promise<{ data: { text: string; confidence: number } }>; terminate(): Promise<unknown> };
let ocrWorker: Promise<TesseractWorker> | null = null;

/** Lazily starts Tesseract.js (English + Filipino). Language data downloads on first use. */
async function getOcr(): Promise<TesseractWorker> {
  if (!ocrWorker) {
    ocrWorker = import("tesseract.js").then(async (T) => (await T.createWorker(["eng", "fil"])) as unknown as TesseractWorker);
    ocrWorker.catch(() => (ocrWorker = null));
  }
  return ocrWorker;
}

export async function renderPdfPage(data: ArrayBuffer, pageNo: number, scale = 2): Promise<HTMLCanvasElement> {
  const task = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) });
  const doc = await task.promise;
  const page = await doc.getPage(pageNo);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  await page.render({ canvas, canvasContext: canvas.getContext("2d")!, viewport } as never).promise;
  await task.destroy();
  return canvas;
}

export function browserDeps(settings: Settings): ProcessDeps {
  return {
    pdfjs: pdfjs as never,
    mammoth: mammoth as never,
    JSZip: JSZip as never,
    ocrImage: async (data, mime) => {
      const w = await getOcr();
      const r = await w.recognize(new Blob([data], { type: mime || "image/png" }));
      return { text: r.data.text, confidence: r.data.confidence };
    },
    ocrPdfPage: async (data, pageNo) => {
      const w = await getOcr();
      const canvas = await renderPdfPage(data, pageNo, 2);
      const r = await w.recognize(canvas);
      return { text: r.data.text, confidence: r.data.confidence };
    },
    llm: aiClient(settings),
    verify: settings.aiDoubleCheck,
  };
}

export const ACCEPT = ".pdf,.docx,.pptx,.txt,.md,.markdown,.png,.jpg,.jpeg,.webp,application/pdf,image/*,text/plain";
