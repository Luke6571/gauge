"use client";

import { toggleFocus, useFocusMode } from "./focus-mode";

/** Hides the sidebar, or brings it back (⌘\). */
export function SidebarToggle({ className = "" }: { className?: string }) {
  const away = useFocusMode();
  return (
    <button type="button" aria-label={away ? "Show the sidebar" : "Hide the sidebar"} title={`${away ? "Show" : "Hide"} the sidebar  ⌘\\`} onClick={toggleFocus} className={`h-9 w-9 place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--chip)] hover:text-[var(--ink)] ${className}`}>
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
        <rect x="2" y="3" width="14" height="12" rx="3" />
        <path d="M7 3 V15" />
      </svg>
    </button>
  );
}
