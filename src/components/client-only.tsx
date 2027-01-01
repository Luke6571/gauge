"use client";

import dynamic from "next/dynamic";
import { NoteBones, Orbit } from "./Bones";

/** Browser-only widgets (they touch window/canvas), loaded lazily. */
export const NoteEditor = dynamic(() => import("./editor/NoteEditor").then((m) => m.NoteEditor), {
  ssr: false,
  loading: () => <div className="px-4 md:px-[54px]"><NoteBones title={false} /></div>,
});

export const PdfViewer = dynamic(() => import("./PdfViewer"), {
  ssr: false,
  loading: () => <div className="gauge-bones rounded-2xl border border-[var(--border)] bg-[var(--menu)] px-4 pb-64 pt-3" role="status" aria-label="Opening"><i style={{ width: "45%" }} /></div>,
});

export const MapView = dynamic(() => import("./map/MapView").then((m) => m.MapView), {
  ssr: false,
  loading: () => <Orbit />,
});
