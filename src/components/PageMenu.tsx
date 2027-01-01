"use client";

import { OPEN_MENU, type OpenMenu } from "./Sidebar";

/** The ⋯ at the top right of a particle's page: the same menu as its sidebar row (the sidebar draws it). */
export function PageMenu({ id, title, className = "" }: { id: string; title: string; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`Options for ${title}`}
      aria-haspopup="menu"
      onClick={(e) => {
        const home = e.currentTarget.closest("[data-particle]");
        const detail: OpenMenu = {
          id,
          anchor: e.currentTarget.getBoundingClientRect(),
          // On its own page a particle is renamed in its title.
          rename: () => home?.querySelector<HTMLTextAreaElement>("[aria-label=Title]")?.select(),
        };
        e.currentTarget.focus(); // Safari doesn't on a click, and the menu gives the focus back here
        window.dispatchEvent(new CustomEvent(OPEN_MENU, { detail }));
      }}
      className={`flex h-8 w-8 items-center justify-center rounded text-lg leading-none text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)] ${className}`}
    >
      ⋯
    </button>
  );
}
