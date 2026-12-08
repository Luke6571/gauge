"use client";

import "react-pdf/dist/Page/AnnotationLayer.css";
import "react-pdf/dist/Page/TextLayer.css";
import { useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const BATCH = 5;

/** Shows a stored PDF a few pages at a time so long lecture decks stay light. */
export default function PdfViewer({ fileId }: { fileId: string }) {
  const [pages, setPages] = useState(0);
  const [shown, setShown] = useState(BATCH);
  const [error, setError] = useState<string | null>(null);

  if (error) return <p role="alert" className="text-sm text-[var(--bad)]">Could not open this PDF: {error}</p>;

  return (
    <div className="max-h-[80vh] overflow-y-auto rounded border bg-[var(--chip)] p-2">
      <Document
        file={`/api/files/${fileId}`}
        onLoadSuccess={({ numPages }) => setPages(numPages)}
        onLoadError={(e) => setError(e.message)}
        loading={<p className="p-4 text-sm text-[var(--muted)]">Loading PDF…</p>}
      >
        {Array.from({ length: Math.min(shown, pages) }, (_, i) => (
          <Page key={i} pageNumber={i + 1} width={720} className="mx-auto mb-2 shadow" />
        ))}
      </Document>
      {shown < pages && (
        <button className="mx-auto block rounded border px-3 py-1 text-sm" onClick={() => setShown((s) => s + BATCH)}>
          Show more pages ({shown} of {pages})
        </button>
      )}
    </div>
  );
}
