import type { NodeLevel } from "@/lib/types";

export const LEVELS: NodeLevel[] = ["field", "topic", "concept", "detail"];

/** The level one below `level`, or null for details (they have no children). */
export function childLevel(level: NodeLevel): NodeLevel | null {
  return LEVELS[LEVELS.indexOf(level) + 1] ?? null;
}

/** Levels a new particle may take under `parent`: one level down, plus leptons (concepts) under a field and neutrinos (details) under a hadron. */
export function allowedChildLevels(parent: NodeLevel): NodeLevel[] {
  const next = childLevel(parent);
  if (!next) return [];
  if (parent === "field") return [next, "concept"];
  if (parent === "topic") return [next, "detail"];
  return [next];
}
