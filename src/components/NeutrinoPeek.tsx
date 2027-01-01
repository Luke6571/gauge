"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { peekAction } from "@/app/actions";
import type { FontId } from "@/lib/theme";
import { NoteBones } from "./Bones";
import { NoteEditor } from "./client-only";
import { PeekContext } from "./editor/node-link";
import { popIn } from "./motion";
import { Interactions } from "./Interactions";
import { NodeTitle } from "./NodeControls";
import { PageMenu } from "./PageMenu";

type Peeked = Extract<Awaited<ReturnType<typeof peekAction>>, { ok: true }>["data"];

/** A neutrino opened beside the text it belongs to (like a side peek): its name, symbol, interactions and own note. */
export function NeutrinoPeek({ id, title, font, onClose }: { id: string; title?: string; font: FontId; onClose: () => void }) {
  const [data, setData] = useState<Peeked | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // (The host keys this panel by neutrino, so a new one starts empty.)
    let cancelled = false;
    peekAction(id).then((res) => {
      if (cancelled) return;
      if (res.ok) setData(res.data);
      else setError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Escape first closes a menu or box that is open over it.
      if (e.key === "Escape" && !document.querySelector("[role=menu], .gauge-pop[role=dialog]")) onClose();
    };
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [onClose]);

  return (
    <aside
      ref={popIn}
      data-motion="slide"
      data-particle
      data-font={font}
      role="dialog"
      aria-label={data?.node.title ?? title ?? "Neutrino"}
      className="fixed bottom-0 right-0 top-16 z-40 flex w-[min(560px,92vw)] flex-col border-l border-[var(--border)] bg-[var(--bg)] text-[var(--ink)] shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] py-2 pl-4 pr-4 text-sm md:pl-12 md:pr-6 text-[var(--muted)]">
        <span>Neutrino{data?.node.parentTitle ? ` in ${data.node.parentTitle}` : ""}</span>
        <span className="flex items-center gap-1">
          {data && <Interactions key={`peek-int-${id}`} nodeId={id} initial={data.interactions} />}
          <PageMenu id={id} title={data?.node.title ?? title ?? "neutrino"} />
          <button type="button" aria-label="Close" onClick={onClose} className="px-1 text-base hover:text-[var(--ink)]">
            ✕
          </button>
        </span>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 md:px-12">
        {error && <p role="alert" className="text-sm text-[var(--bad)]">{error}</p>}
        {!data && !error && (
          <>
            {title && <p className="gauge-title text-3xl font-semibold">{title}</p>}
            <NoteBones title={!title} />
          </>
        )}
        {data && (
          <>
            <NodeTitle key={`peek-title-${id}`} id={id} title={data.node.title} symbol={data.node.symbol} small />
            <div className="-mx-4 pt-2 md:-mx-12">
              <NoteEditor key={data.page.id} here={data.here} noteId={data.page.id} nodeId={id} initialContent={data.page.content} existing={data.existing} updatedAt={data.page.updated_at} />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}

/** Gives a particle's screen its side peek: `?peek={neutrino}` opens it; highlighted neutrino words open it too. */
export function PeekHost({ font, children }: { font: FontId; children: ReactNode }) {
  const peekId = useSearchParams().get("peek");
  // Only the address bar changes (no reload of the screen): Next keeps useSearchParams in step.
  const [titles, setTitles] = useState<Record<string, string>>({});
  const open = useCallback((id: string, title?: string) => {
    if (title) setTitles((t) => ({ ...t, [id]: title }));
    window.history.replaceState(null, "", `${window.location.pathname}?peek=${id}`);
  }, []);
  const close = useCallback(() => window.history.replaceState(null, "", window.location.pathname), []);
  const value = useMemo(() => ({ open }), [open]);
  return (
    <PeekContext.Provider value={value}>
      {children}
      {peekId && <NeutrinoPeek key={peekId} id={peekId} title={titles[peekId]} font={font} onClose={close} />}
    </PeekContext.Provider>
  );
}
