"use client";

import { useCallback, useEffect, useState } from "react";
import { pdfjs } from "react-pdf";
import { ReadingView } from "./pdf/ReadingView";
import { Sheets, type PdfDoc } from "./pdf/Sheets";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const PIECE = 4 * 1024 * 1024; // bytes asked for at a time; small pieces make a big file slow to start

const action = "rounded-full px-3 py-1 text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]";

/** A stored PDF in a note: its name, its sheets as wide as the note, and a larger view for reading. */
export default function PdfViewer({ fileId, name = "" }: { fileId: string; name?: string }) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(1);
  const [large, setLarge] = useState(false);
  const close = useCallback(() => setLarge(false), []);
  const url = `/api/files/${fileId}`;
  const title = name.replace(/\.pdf$/i, "") || "PDF";

  useEffect(() => {
    let here = true;
    const task = pdfjs.getDocument({ url, rangeChunkSize: PIECE });
    task.promise.then(
      (d) => here && setDoc(d),
      (e: Error) => here && setError(e.message),
    );
    return () => {
      here = false;
      setDoc(null);
      void task.destroy();
    };
  }, [url]);

  return (
    <figure className="m-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--menu)]">
      <figcaption className="flex items-center gap-2 px-4 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate" title={title}>
          {title}
        </span>
        {doc && doc.numPages > 1 && (
          <span className="shrink-0 px-2 tabular-nums text-[var(--muted)]">
            {reading} of {doc.numPages}
          </span>
        )}
        <button type="button" className={action} disabled={!doc} onClick={() => setLarge(true)}>
          Read larger
        </button>
        <a href={url} target="_blank" rel="noreferrer" className={`${action} gauge-plain`}>
          Open
        </a>
      </figcaption>
      {error ? (
        <div role="alert" className="px-4 pb-4 text-sm text-[var(--bad)]">
          Could not open this PDF: {error}
        </div>
      ) : doc ? (
        <Sheets doc={doc} onReading={setReading} label={title} className="max-h-[85vh] px-3 pb-3" />
      ) : (
        <div className="gauge-bones px-3 pb-3" role="status" aria-label="Opening"><i style={{ height: "50vh", marginTop: 0 }} /></div>
      )}
      {large && doc && <ReadingView doc={doc} title={title} onClose={close} />}
    </figure>
  );
}
