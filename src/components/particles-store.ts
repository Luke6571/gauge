"use client";

import { useSyncExternalStore } from "react";
import { listAllNodesAction } from "@/app/actions";
import { kindOf, type ParticleKind } from "@/lib/particles";
import { fieldColour, type Theme } from "@/lib/theme";
import type { GraphNode } from "@/lib/types";
import { buildTree } from "./sidebar-tree";

/** Every particle, as last read. Kept in this browser too (logging out clears it), so a visit starts with the list already there. */
const KEY = "gauge:particles";
const NONE: GraphNode[] = [];
let nodes: GraphNode[] | null = null;
const listeners = new Set<() => void>();

function remembered(): GraphNode[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]");
  } catch {
    return [];
  }
}

const KEPT = ["id", "title", "level", "parent_id", "symbol", "colour", "font", "hidden", "sort_order"] as const;

export const readParticles = (): GraphNode[] => (nodes ??= typeof localStorage === "undefined" ? [] : remembered());

export function keepParticles(next: GraphNode[]) {
  nodes = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next.map((n) => Object.fromEntries(KEPT.map((k) => [k, n[k]])))));
  } catch {
    // Full or turned off: the list is read again next time.
  }
  listeners.forEach((f) => f());
}

export async function refreshParticles() {
  const res = await listAllNodesAction();
  if (res.ok) keepParticles(res.data);
  return res;
}

const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f));

export const useParticles = (): GraphNode[] => useSyncExternalStore(subscribe, readParticles, () => NONE);

export type Seen = { id: string; title: string; symbol: string | null; kind: ParticleKind; colour: string; path: { id: string; title: string }[] };

/** Each particle with its kind, its field's colour, and where it sits (field first), in the sidebar's order. */
export function seeParticles(all: GraphNode[], theme: Theme): Seen[] {
  const out: Seen[] = [];
  buildTree(all).forEach((field, i) => {
    const colour = fieldColour(field.colour ?? null, i, theme);
    const walk = (item: typeof field, parent: GraphNode["level"] | null, path: Seen["path"]) => {
      out.push({ id: item.id, title: item.title, symbol: item.symbol ?? null, kind: kindOf(item.level, parent), colour, path });
      item.children.forEach((c) => walk(c, item.level, [...path, { id: item.id, title: item.title }]));
    };
    walk(field, null, []);
  });
  return out;
}

/** What comes before and after a particle when its field is read from top to bottom (neutrinos sit beside the text, so they are passed over). */
export function neighbours(seen: Seen[], id: string): { before: Seen | null; after: Seen | null } {
  const field = (s: Seen) => s.path[0]?.id ?? s.id;
  const me = seen.find((s) => s.id === id);
  if (!me || me.kind === "field") return { before: null, after: null };
  const row = seen.filter((s) => s.kind !== "field" && s.kind !== "neutrino" && field(s) === field(me));
  const at = row.findIndex((s) => s.id === id);
  return at < 0 ? { before: null, after: null } : { before: row[at - 1] ?? null, after: row[at + 1] ?? null };
}
