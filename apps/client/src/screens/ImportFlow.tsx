import { useRef, useState } from "react";
import { ImportError, MAX_BYTES, processDocument, type Progress, type ProcessResult } from "@app/reviewer";
import type { Nav } from "../App";
import { ACCEPT, browserDeps } from "../lib/import";
import { store, useStore, type DocumentRecord } from "../lib/store";
import { checkAchievements } from "../lib/achievements";
import { aiClient, aiLabel } from "../lib/ai";

type Phase = { name: "pick" } | { name: "confirm"; file: File } | { name: "processing"; file: File; progress: Progress | null } | { name: "done"; doc: DocumentRecord; result: ProcessResult } | { name: "error"; message: string };

const BLOB_LIMIT = 40 * 1024 * 1024; // keep originals up to 40 MB for "view source"

/** Import → checks → estimate → per-chapter processing → report (UI_UX §5). Runs on this device. */
export function ImportFlow({ reviewerId, nav }: { reviewerId: string; nav: Nav }) {
  const reviewer = useStore((s) => s.reviewers.find((r) => r.id === reviewerId));
  const settings = useStore((s) => s.settings);
  const [phase, setPhase] = useState<Phase>({ name: "pick" });
  const [perChapter, setPerChapter] = useState(20);
  const inputRef = useRef<HTMLInputElement>(null);
  if (!reviewer) return <div className="screen"><p>Reviewer not found.</p></div>;

  const run = async (file: File, onlyChapters?: string[], existingDoc?: DocumentRecord) => {
    setPhase({ name: "processing", file, progress: null });
    const docId = existingDoc?.id ?? `doc-${Date.now()}`;
    const data = await file.arrayBuffer();
    const record: DocumentRecord = existingDoc ?? {
      id: docId,
      reviewerId,
      filename: file.name,
      mimeType: file.type,
      sizeBytes: file.size,
      pageCount: 0,
      status: "processing",
      blob: file.size <= BLOB_LIMIT ? file : undefined,
      createdAt: new Date().toISOString(),
    };
    await store.saveDocument({ ...record, status: "processing" });
    try {
      const result = await processDocument(
        { data, filename: file.name, mime: file.type, reviewerId, reviewerTitle: reviewer.title, documentId: docId, questionsPerChapter: perChapter, existing: store.questionsOf(reviewerId), onlyChapters },
        browserDeps(settings),
        (p) => setPhase({ name: "processing", file, progress: p }),
      );
      await store.saveQuestions(result.questions);
      const prev = existingDoc?.report;
      const chapters = prev && onlyChapters ? prev.chapters.map((c) => result.report.chapters.find((r) => r.title === c.title) ?? c) : result.report.chapters;
      const failed = chapters.filter((c) => c.status === "failed").length;
      const doc: DocumentRecord = {
        ...record,
        pageCount: result.pages.length,
        status: failed ? "needs_review" : "completed",
        report: { ...result.report, chapters },
        chunks: onlyChapters && existingDoc?.chunks ? existingDoc.chunks : result.chunks.filter((c) => c.cls !== "noise").map((c) => ({ id: c.id, chapterTitle: c.chapterTitle, sectionTitle: c.sectionTitle, text: c.text, pageStart: c.pageStart })),
      };
      await store.saveDocument(doc);
      await checkAchievements();
      setPhase({ name: "done", doc, result });
    } catch (e) {
      const message = e instanceof ImportError ? e.message : `Processing failed: ${(e as Error).message}`;
      await store.saveDocument({ ...record, status: "failed", report: { chapters: [], unreadablePages: [], extractedQuestions: 0, generatedQuestions: 0, validated: 0, needsReview: 0, failed: 0, duplicatesRemoved: 0, method: "", notes: [message] } });
      setPhase({ name: "error", message });
    }
  };

  return (
    <div className="screen">
      <button className="btn ghost small" onClick={() => nav({ name: "reviewer", id: reviewerId })}>← {reviewer.title}</button>
      <h1>Import material</h1>

      {phase.name === "pick" && (
        <>
          <div className="card">
            <p>PDF, Word (.docx), PowerPoint (.pptx), text/Markdown, or a photo of a page (PNG/JPG). Up to 100 MB.</p>
            <ul className="small muted">
              <li>Existing questions with answer keys are kept word for word.</li>
              <li>Lessons become new questions, each citing the page it came from.</li>
              <li>Nothing is used in study sessions until it passes validation and you approve it.</li>
            </ul>
            <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setPhase(f.size > MAX_BYTES ? { name: "error", message: `The file is ${(f.size / 1048576).toFixed(0)} MB; the limit is 100 MB.` } : { name: "confirm", file: f }); }} />
            <button className="btn primary block" onClick={() => inputRef.current?.click()}>Choose a file</button>
          </div>
          <p className="muted small">{aiClient(settings) ? `AI questions: ${aiLabel(settings)}. Chapter text is sent to it; the rest stays on this device.` : "Processing happens entirely on this device with the built-in generator. Add a free AI key in Profile for richer questions."}</p>
        </>
      )}

      {phase.name === "confirm" && (
        <div className="card">
          <strong>{phase.file.name}</strong>
          <div className="muted small">{(phase.file.size / 1048576).toFixed(1)} MB</div>
          <label className="lbl">New questions per chapter (at most)</label>
          <select className="field" value={perChapter} onChange={(e) => setPerChapter(Number(e.target.value))}>
            {[10, 20, 40, 80].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <p className="muted small">Estimate: a few seconds per chapter on this device{/\.(png|jpe?g|webp)$/i.test(phase.file.name) ? ", plus text recognition for the image (needs internet the first time to download language data)" : ""}.</p>
          <div className="row">
            <button className="btn ghost grow" onClick={() => setPhase({ name: "pick" })}>Back</button>
            <button className="btn primary grow" onClick={() => run(phase.file)}>Start processing</button>
          </div>
        </div>
      )}

      {phase.name === "processing" && (
        <div className="card" aria-live="polite">
          <strong>Processing {phase.file.name}</strong>
          <p className="small">{phase.progress?.message ?? "Starting…"}</p>
          <div className="bar"><span style={{ width: `${phase.progress && phase.progress.total ? Math.round((phase.progress.done / phase.progress.total) * 100) : 5}%` }} /></div>
          <p className="muted small">Keep this screen open. Large books can take a minute or two.</p>
        </div>
      )}

      {phase.name === "error" && (
        <div className="card">
          <strong style={{ color: "var(--coral-500)" }}>Import failed</strong>
          <p>{phase.message}</p>
          <button className="btn primary" onClick={() => setPhase({ name: "pick" })}>Try another file</button>
        </div>
      )}

      {phase.name === "done" && (
        <ReportCard
          doc={phase.doc}
          onReview={() => nav({ name: "reviewer", id: reviewerId })}
          onRetry={phase.doc.blob ? () => run(new File([phase.doc.blob!], phase.doc.filename, { type: phase.doc.mimeType }), phase.doc.report!.chapters.filter((c) => c.status === "failed").map((c) => c.title), phase.doc) : undefined}
          onApprove={async () => {
            const now = new Date().toISOString();
            await store.saveQuestions(store.questionsOf(reviewerId).filter((q) => q.sources.some((s) => s.documentId === phase.doc.id) && q.validationStatus === "validated" && q.approvalStatus === "unreviewed").map((q) => ({ ...q, approvalStatus: "approved" as const, updatedAt: now })));
            nav({ name: "reviewer", id: reviewerId });
          }}
        />
      )}
    </div>
  );
}

function ReportCard({ doc, onReview, onApprove, onRetry }: { doc: DocumentRecord; onReview: () => void; onApprove: () => void; onRetry?: () => void }) {
  const r = doc.report!;
  const failed = r.chapters.filter((c) => c.status === "failed");
  return (
    <div className="card">
      <strong>Processing report: {doc.filename}</strong>
      <div className="small" style={{ margin: "8px 0" }}>
        {doc.pageCount} pages · read with {r.method}
        <br />
        {r.extractedQuestions} existing questions extracted · {r.generatedQuestions} generated · {r.duplicatesRemoved} duplicates removed
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <span className="chip ok">{r.validated} validated</span>
        <span className="chip warn">{r.needsReview} need review</span>
        <span className="chip bad">{r.failed} failed</span>
      </div>
      {r.unreadablePages.length > 0 && <p style={{ color: "var(--coral-500)" }} className="small">Could not read reliably: page{r.unreadablePages.length > 1 ? "s" : ""} {r.unreadablePages.join(", ")}. Questions from those pages are marked for review.</p>}
      <h2>Chapters</h2>
      {r.chapters.map((c, i) => (
        <div key={i} className="row spread small" style={{ padding: "4px 0" }}>
          <span>{c.title}</span>
          <span className={`chip ${c.status === "completed" ? "ok" : c.status === "failed" ? "bad" : "warn"}`}>{c.status === "completed" ? `${c.questions} questions` : c.status === "failed" ? `failed: ${c.error ?? ""}` : "needs review"}</span>
        </div>
      ))}
      {r.notes.map((n, i) => <p key={i} className="muted small">{n}</p>)}
      <div className="stack" style={{ marginTop: 12 }}>
        {r.validated > 0 && <button className="btn primary block" onClick={onApprove}>Approve {r.validated} validated questions</button>}
        <button className="btn block" onClick={onReview}>Review questions one by one</button>
        {failed.length > 0 && onRetry && <button className="btn teal block" onClick={onRetry}>Retry {failed.length} failed chapter{failed.length > 1 ? "s" : ""}</button>}
      </div>
    </div>
  );
}
