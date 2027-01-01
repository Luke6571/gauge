import type { Seen } from "./particles-store";

/** How well a name answers what was typed; 0 is not at all. Every word must be in the name or in where it sits. */
function score(s: Seen, q: string, words: string[]): number {
  const t = s.title.toLowerCase();
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (new RegExp(`(^|[^\\p{L}\\p{N}])${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(t)) return 60;
  if (t.includes(q)) return 40;
  const where = s.path.map((p) => p.title.toLowerCase()).join(" ");
  const inName = words.filter((w) => t.includes(w)).length;
  return inName && words.every((w) => t.includes(w) || where.includes(w)) ? 20 + inName : 0;
}

const WEIGHT = { field: 6, hadron: 4, quark: 2, lepton: 2, neutrino: 0 };

/** Particles whose name answers `query`, best first; what was opened lately and what holds others comes first among equals. */
export function findSeen(seen: Seen[], query: string, recent: string[], max = 7): Seen[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/);
  return seen
    .map((s) => ({ s, n: score(s, q, words) }))
    .filter((x) => x.n > 0)
    .map(({ s, n }) => ({ s, n: n + WEIGHT[s.kind] + (recent.includes(s.id) ? 8 : 0) }))
    .sort((a, b) => b.n - a.n || a.s.title.length - b.s.title.length)
    .slice(0, max)
    .map((x) => x.s);
}
