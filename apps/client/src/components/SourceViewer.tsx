import { useEffect, useRef, useState } from "react";
import { store } from "../lib/store";
import { renderPdfPage } from "../lib/import";

/** Shows the original page a question came from (PDF page image, or the quoted text for other formats). */
export function SourceViewer({ documentId, page, quote, onClose }: { documentId: string; page: number; quote?: string; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const doc = store.state.documents.find((d) => d.id === documentId);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!doc?.blob) return setError("The original file is not stored on this device.");
      if (doc.mimeType !== "application/pdf" && !doc.filename.toLowerCase().endsWith(".pdf")) return;
      try {
        const canvas = await renderPdfPage(await doc.blob.arrayBuffer(), page, 1.5);
        if (cancelled || !host.current) return;
        canvas.style.width = "100%";
        canvas.style.height = "auto";
        host.current.replaceChildren(canvas);
      } catch (e) {
        setError(`Could not render page ${page}: ${(e as Error).message}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [doc, page]);

  return (
    <div className="overlay" style={{ position: "fixed", zIndex: 60, alignItems: "flex-start" }}>
      <div className="card light" style={{ width: "100%", maxWidth: 720 }}>
        <div className="row spread">
          <strong>{doc?.filename ?? "Source"} · page {page}</strong>
          <button className="btn small" style={{ background: "var(--ink-700)", color: "white" }} onClick={onClose}>Close</button>
        </div>
        {quote && (
          <blockquote style={{ borderLeft: "4px solid var(--brass-500)", margin: "10px 0", padding: "6px 10px", background: "#fff7e0" }}>{quote}</blockquote>
        )}
        {error && <p style={{ color: "var(--coral-500)" }}>{error}</p>}
        <div ref={host} />
      </div>
    </div>
  );
}
