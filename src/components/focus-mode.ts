"use client";

import { useSyncExternalStore } from "react";
import { FOCUS_KEY } from "@/lib/theme";

/** The sidebar out of the way: remembered in this browser, and set before the first paint by the script in the root layout. */

const subscribe = (f: () => void) => {
  const obs = new MutationObserver(f);
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-focus"] });
  return () => obs.disconnect();
};

export const useFocusMode = () => useSyncExternalStore(subscribe, () => document.documentElement.hasAttribute("data-focus"), () => false);

export function toggleFocus() {
  const on = document.documentElement.toggleAttribute("data-focus");
  try {
    if (on) localStorage.setItem(FOCUS_KEY, "1");
    else localStorage.removeItem(FOCUS_KEY);
  } catch {
    // Not remembered past this visit.
  }
}
