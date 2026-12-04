import type { NodeLevel } from "@/lib/types";

export const LEVELS: NodeLevel[] = ["field", "topic", "concept", "detail"];

/** The level one below `level`, or null for details (they have no children). */
export function childLevel(level: NodeLevel): NodeLevel | null {
  return LEVELS[LEVELS.indexOf(level) + 1] ?? null;
}
