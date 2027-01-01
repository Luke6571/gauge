"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { SidebarToggle } from "./SidebarToggle";
import { typing } from "./typing";

/** The sidebar beside the content; on a phone there is no room, so a button opens it over the content. */
export function SidebarDrawer({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const drawer = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (!open) return;
    drawer.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      // Escape first belongs to a name being typed, or to a menu or box opened from the list.
      if (e.key !== "Escape" || typing(document.activeElement) || document.querySelector(".gauge-pop:is([role=menu], [role=dialog], [role=alertdialog])")) return;
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <div
        ref={drawer}
        tabIndex={-1}
        className={`outline-none ${open ? "" : "max-md:hidden"} max-md:fixed max-md:bottom-0 max-md:left-0 max-md:top-16 max-md:z-30 max-md:flex max-md:shadow-2xl md:contents`}
        onClick={(e) => {
          if ((e.target as Element).closest("a")) setOpen(false);
        }}
      >
        {sidebar}
      </div>
      {open && <button type="button" aria-label="Close particles" onClick={close} className="fixed inset-x-0 bottom-0 top-16 z-20 bg-black/40 md:hidden" />}
      <div className="relative min-w-0 flex-1 gauge-screen">
        <SidebarToggle className="gauge-bring-back" />
        <button ref={button} type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="min-h-11 px-4 pt-3 text-sm text-[var(--muted)] md:hidden">
          <span aria-hidden="true">☰ </span>Particles
        </button>
        {children}
      </div>
    </>
  );
}
