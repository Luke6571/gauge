"use client";

import { useSyncExternalStore } from "react";

const CHANGED = "gauge:collapsed";
const key = (name: string) => `gauge:collapsed:${name}`;

function read(name: string, start: boolean) {
  try {
    const kept = localStorage.getItem(key(name));
    return kept === null ? start : kept === "1";
  } catch {
    return start;
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(CHANGED, cb);
  return () => window.removeEventListener(CHANGED, cb);
}

/** Whether a panel is collapsed, remembered in this browser; `start` is how it is before the user touches it. */
export function useCollapsed(name: string, start = false): [boolean, () => void] {
  const collapsed = useSyncExternalStore(subscribe, () => read(name, start), () => start);
  const toggle = () => {
    try {
      localStorage.setItem(key(name), collapsed ? "0" : "1");
    } catch {}
    window.dispatchEvent(new Event(CHANGED));
  };
  return [collapsed, toggle];
}
