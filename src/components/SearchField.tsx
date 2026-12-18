"use client";

import type { InputHTMLAttributes } from "react";

export function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" className={className}>
      <circle cx="6.8" cy="6.8" r="4.6" />
      <path d="M10.3 10.3 L14 14" />
    </svg>
  );
}

/** A round search icon that unrolls into a box to type in, pushing aside what is `beside` it. It stays open while it holds words. */
export function SearchField({ label, beside, ground = "var(--chip)", ...rest }: { label: string; beside?: string; ground?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="gauge-search" data-filled={rest.value ? "" : undefined}>
      <label style={{ background: ground }} title={label}>
        <SearchIcon />
        <input type="search" aria-label={label} {...rest} />
      </label>
      {beside && <span aria-hidden="true">{beside}</span>}
    </div>
  );
}
