"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { pdfjs } from "react-pdf";
import { ReadingView } from "./pdf/ReadingView";
import { Sheets, type PdfDoc } from "./pdf/Sheets";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();

const PIECE = 4 * 1024 * 1024; // bytes asked for at a time; small pieces make a big file slow to start

const action = "rounded-full px-3 py-1 text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)] disabled:pointer-events-none disabled:opacity-40";

/** A stored PDF in a note: its name, its sheets as wide as the note, and a larger view for reading.
 *  The first sheet is part of the note; the others open under it, so nothing scrolls inside anything. */
export default function PdfViewer({ fileId, name = "" }: { fileId: string; name?: string }) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [error, setError] = useState(false);
  const [tries, setTries] = useState(0);
  const [all, setAll] = useState(false);
  const box = useRef<HTMLElement>(null);
  const papers = useRef<HTMLDivElement>(null);
  const [large, setLarge] = useState(false);
  const close = useCallback(() => setLarge(false), []);
  const url = `/api/files/${fileId}`;
  const title = name.replace(/\.pdf$/i, "") || "PDF";

  useEffect(() => {
    let here = true;
    const task = pdfjs.getDocument({ url, rangeChunkSize: PIECE });
    task.promise.then(
      (d) => here && setDoc(d),
      () => here && setError(true),
    );
    return () => {
      here = false;
      setDoc(null);
      void task.destroy();
    };
  }, [url, tries]);

  // A press on a sheet is for the sheet, not for the editor around it.
  useEffect(() => {
    const el = papers.current;
    const keep = (e: MouseEvent) => {
      e.stopPropagation();
      // A press on bare paper selects nothing; otherwise the browser would light up every word on every sheet.
      if (!(e.target as Element).closest(".textLayer span, button")) e.preventDefault();
    };
    el?.addEventListener("mousedown", keep);
    return () => el?.removeEventListener("mousedown", keep);
  }, [doc]);

  return (
    <figure
      ref={box}
      className="m-0 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--menu)]"
    >
      <figcaption className="flex font-sans items-center gap-2 px-4 py-2 text-sm">
        <span className="min-w-0 flex-1 truncate" title={title}>
          {title}
        </span>
        <button type="button" className={action} disabled={!doc} onClick={() => setLarge(true)}>
          Read larger
        </button>
        <a href={url} target="_blank" rel="noreferrer" className={`${action} gauge-plain`}>
          Open
        </a>
      </figcaption>
      {error ? (
        <div role="alert" className="px-4 pb-4 text-sm text-[var(--muted)]">
          This PDF didn’t open.{" "}
          <button
            type="button"
            className="text-[var(--link)] underline underline-offset-2"
            onClick={() => {
              setError(false);
              setTries(tries + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : doc ? (
        <div ref={papers}>
          <Sheets doc={doc} first={all ? Infinity : 1} label={title} className="px-3 pb-3" />
          {doc.numPages > 1 && (
            <button
              type="button"
              aria-expanded={all}
              className="block min-h-11 w-full border-t border-[var(--border)] px-4 font-sans text-[15px] text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)]"
              onClick={() => {
                setAll(!all);
                if (all) box.current?.scrollIntoView({ block: "start" });
              }}
            >
              {all ? "Show only the first sheet" : `Show all ${doc.numPages} sheets`}
            </button>
          )}
        </div>
      ) : (
        <div className="gauge-bones px-3 pb-3" role="status" aria-label="Opening"><i style={{ height: "50vh", marginTop: 0 }} /></div>
      )}
      {large && doc && <ReadingView doc={doc} title={title} onClose={close} />}
    </figure>
  );
}
