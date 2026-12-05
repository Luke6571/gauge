"use client";

import dynamic from "next/dynamic";

/** Browser-only widgets (they touch window/canvas), loaded lazily. */
export const NoteEditor = dynamic(() => import("./editor/NoteEditor").then((m) => m.NoteEditor), {
  ssr: false,
  loading: () => <p className="text-sm text-[var(--muted)]">Loading editor…</p>,
});

export const PdfViewer = dynamic(() => import("./PdfViewer"), {
  ssr: false,
  loading: () => <p className="text-sm text-[var(--muted)]">Loading viewer…</p>,
});

export const MapView = dynamic(() => import("./map/MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <p className="p-8 text-sm text-[var(--muted)]">Loading map…</p>,
});
