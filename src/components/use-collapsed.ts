"use client";

import { useSyncExternalStore } from "react";

const CHANGED = "gauge:collapsed";
const key = (name: string) => `gauge:collapsed:${name}`;

function read(name: string) {
  try {
    return localStorage.getItem(key(name)) === "1";
  } catch {
    return false;
  }
}
function subscribe(cb: () => void) {
  window.addEventListener(CHANGED, cb);
  return () => window.removeEventListener(CHANGED, cb);
}

/** Whether a panel is collapsed, remembered in this browser; open until the user collapses it. */
export function useCollapsed(name: string): [boolean, () => void] {
  const collapsed = useSyncExternalStore(subscribe, () => read(name), () => false);
  const toggle = () => {
    try {
      localStorage.setItem(key(name), collapsed ? "0" : "1");
    } catch {}
    window.dispatchEvent(new Event(CHANGED));
  };
  return [collapsed, toggle];
}
