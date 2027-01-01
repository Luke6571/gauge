"use client";

import { useSyncExternalStore } from "react";

/** The particles opened last in this browser, newest first. */
const KEY = "gauge:recent";
const KEEP = 24;
const NONE: string[] = [];
let ids: string[] | null = null;
const listeners = new Set<() => void>();

function read(): string[] {
  if (ids) return ids;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    ids = Array.isArray(saved) ? saved.filter((x): x is string => typeof x === "string") : [];
  } catch {
    ids = [];
  }
  return ids;
}

export function rememberVisit(id: string) {
  if (read()[0] === id) return;
  ids = [id, ...read().filter((x) => x !== id)].slice(0, KEEP);
  try {
    localStorage.setItem(KEY, JSON.stringify(ids));
  } catch {
    // Not remembered past this visit.
  }
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));
export const useRecent = (): string[] => useSyncExternalStore(subscribe, read, () => NONE);
