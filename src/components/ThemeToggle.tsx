"use client";

import { THEME_COOKIE } from "@/lib/theme";
import { inkFrom } from "./motion";
import { useTheme } from "./use-theme";

/** Dark ↔ light, remembered for a year. The new colours spread from `from` like ink. */
export function switchTheme(from: HTMLElement) {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  inkFrom(from, () => (document.documentElement.dataset.theme = next));
  document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
}

/** Daylight/Night (a sun or moon on a phone): switches dark ↔ light and remembers it for a year. The new colours spread from here like ink. */
export function ThemeToggle() {
  const theme = useTheme();
  const next = theme === "dark" ? "light" : "dark";
  const word = theme === "dark" ? "Daylight" : "Night";
  return (
    <button
      type="button"
      aria-label={`${word}: Switch to ${next} theme`}
      onClick={(e) => switchTheme(e.currentTarget)}
      className="grid min-h-11 place-items-center px-1 text-[var(--muted)] hover:text-[var(--ink)]"
    >
      <span className="max-md:hidden">{word}</span>
      <span className="md:hidden">{theme === "dark" ? (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
          <circle cx="8" cy="8" r="3.2" />
          <path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6L13 13M3 13l1.4-1.4M11.6 4.4L13 3" />
        </svg>
      ) : (
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
          <path d="M13 9.5A5.5 5.5 0 1 1 6.5 3a4.5 4.5 0 0 0 6.5 6.5z" />
        </svg>
      )}</span>
    </button>
  );
}
