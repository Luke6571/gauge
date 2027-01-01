"use client";

import { useSyncExternalStore } from "react";
import { WIDE_COOKIE } from "@/lib/theme";

const subscribe = (onChange: () => void) => {
  const obs = new MutationObserver(onChange);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-wide"] });
  return () => obs.disconnect();
};

/** Settings: let pages use the full width of the window instead of a reading column. */
export function WideToggle() {
  const wide = useSyncExternalStore(subscribe, () => "wide" in document.documentElement.dataset, () => false);
  const set = (on: boolean) => {
    document.cookie = `${WIDE_COOKIE}=${on ? 1 : 0}; path=/; max-age=31536000; samesite=lax`;
    if (on) document.documentElement.dataset.wide = "";
    else delete document.documentElement.dataset.wide;
  };
  return (
    <label className="gauge-switch">
      <span>
        Wide pages
        <span className="block text-sm text-[var(--muted)]">Use the full width of the window.</span>
      </span>
      <input type="checkbox" checked={wide} onChange={(e) => set(e.target.checked)} />
    </label>
  );
}
