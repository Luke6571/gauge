"use client";

import "react-pdf/dist/Page/TextLayer.css";
import { useEffect, useRef, useState, type RefObject } from "react";
import { pdfjs } from "react-pdf";
import { drawQueue, sharpness, type DrawQueue } from "./draw-queue";

export type PdfDoc = Awaited<ReturnType<typeof pdfjs.getDocument>["promise"]>;

const A4 = 842 / 595;

/** One sheet of a PDF, drawn when it comes near and let go when it is far, so long lecture decks stay light. */
function Sheet({ doc, number, width, scroller, queue }: { doc: PdfDoc; number: number; width: number; /** What it scrolls in; the window when there is none. */ scroller: RefObject<HTMLDivElement | null> | null; queue: DrawQueue }) {
  const frame = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const words = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const [shape, setShape] = useState(A4);

  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: scroller?.current ?? null, rootMargin: "100% 0px" });
    seen.observe(frame.current!);
    return () => seen.disconnect();
  }, [scroller]);

  useEffect(() => {
    if (!near || !width) return;
    const here = paper.current!;
    const text = words.current!;
    let stop = () => {};
    const drop = queue(async (gone) => {
      const page = await doc.getPage(number);
      if (gone()) return;
      const size = page.getViewport({ scale: 1 });
      const scale = width / size.width;
      const height = size.height * scale;
      setShape(size.height / size.width);
      const canvas = document.createElement("canvas");
      const viewport = page.getViewport({ scale: scale * sharpness(width, height, window.devicePixelRatio || 1) });
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      canvas.className = "block h-full w-full";
      const task = page.render({ canvas, viewport });
      stop = () => task.cancel();
      await task.promise;
      if (gone()) return;
      // What was there stays until the new drawing is ready, so zooming never flashes.
      here.replaceChildren(canvas);
      setDrawn(true);
      text.replaceChildren();
      text.style.setProperty("--total-scale-factor", String(scale));
      text.style.setProperty("--scale-factor", String(scale));
      await new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: page.getViewport({ scale }) }).render();
    });
    return () => {
      drop();
      stop();
    };
  }, [near, width, doc, number, queue]);

  useEffect(() => {
    if (near) return;
    paper.current?.replaceChildren();
    words.current?.replaceChildren();
    // The sheet has gone from view: it is drawn again when it comes back.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawn(false);
  }, [near]);

  return (
    <div ref={frame} data-sheet={number} data-drawn={drawn} className="relative mx-auto overflow-hidden rounded-lg bg-[var(--chip)] shadow-[0_2px_14px_var(--shadow)]" style={{ width, height: Math.round(width * shape) }}>
      <div ref={paper} className="h-full w-full" />
      <div ref={words} className="textLayer" />
      {!drawn && <p className="absolute inset-0 grid animate-pulse place-items-center text-sm text-[var(--muted)] motion-reduce:animate-none">Drawing your notes…</p>}
    </div>
  );
}

/** Every sheet, one under another, `zoom` times the room there is (at most `widest` px at 1). Says which one is being read.
 *  With `first`, only that many, as part of what is around them: nothing scrolls inside. */
export function Sheets({ doc, zoom = 1, widest = Infinity, first, onReading, className = "", label }: { doc: PdfDoc; zoom?: number; widest?: number; first?: number; onReading?(n: number): void; className?: string; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [queue] = useState(drawQueue);
  const [room, setRoom] = useState(0);

  useEffect(() => {
    const el = scroller.current!;
    let wait: ReturnType<typeof setTimeout> | undefined;
    const measure = () => {
      const css = getComputedStyle(el);
      setRoom(Math.floor(el.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight)));
    };
    measure();
    const watch = new ResizeObserver(() => {
      clearTimeout(wait);
      wait = setTimeout(measure, 150);
    });
    watch.observe(el);
    return () => {
      clearTimeout(wait);
      watch.disconnect();
    };
  }, []);

  const width = Math.floor(Math.min(room, widest) * zoom);
  // Zooming keeps the place that was being read.
  const was = useRef(width);
  useEffect(() => {
    const el = scroller.current!;
    if (was.current && width && was.current !== width) {
      const by = width / was.current;
      el.scrollTop = (el.scrollTop + el.clientHeight / 2) * by - el.clientHeight / 2;
      el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
    }
    was.current = width;
  }, [width]);

  return (
    <div
      ref={scroller}
      tabIndex={first ? undefined : 0}
      role="region"
      aria-label={label}
      className={`${first ? "" : "overflow-auto"} outline-none focus-visible:outline-2 ${className}`}
      onScroll={(e) => {
        if (!onReading) return;
        const el = e.currentTarget;
        const middle = el.getBoundingClientRect().top + el.clientHeight / 2;
        const at = [...el.querySelectorAll<HTMLElement>("[data-sheet]")].findLast((s) => s.getBoundingClientRect().top <= middle);
        if (at) onReading(Number(at.dataset.sheet));
      }}
    >
      <div className="flex w-max min-w-full flex-col gap-4">
        {width > 0 && Array.from({ length: Math.min(first ?? Infinity, doc.numPages) }, (_, i) => <Sheet key={i} doc={doc} number={i + 1} width={width} scroller={first ? null : scroller} queue={queue} />)}
      </div>
    </div>
  );
}
