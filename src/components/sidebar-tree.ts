import { byOrder } from "@/lib/order";
import type { GraphNode } from "@/lib/types";

export type TreeItem = GraphNode & { children: TreeItem[] };

export function buildTree(nodes: GraphNode[]): TreeItem[] {
  const items = new Map(nodes.map((n) => [n.id, { ...n, children: [] as TreeItem[] }]));
  const roots: TreeItem[] = [];
  for (const item of items.values()) {
    const parent = item.parent_id ? items.get(item.parent_id) : undefined;
    (parent ? parent.children : roots).push(item);
  }
  const sort = (list: TreeItem[]) => {
    list.sort(byOrder);
    list.forEach((i) => sort(i.children));
  };
  sort(roots);
  return roots;
}

/** The rows `id` sits among, itself included (none if it isn't in the tree). */
export function siblingsOf(tree: TreeItem[], id: string): TreeItem[] {
  if (tree.some((t) => t.id === id)) return tree;
  for (const t of tree) {
    const found = siblingsOf(t.children, id);
    if (found.length) return found;
  }
  return [];
}

/** Parent, grandparent, … of `id` (nearest first). */
export function ancestorIds(nodes: GraphNode[], id: string): string[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const out: string[] = [];
  let cur = byId.get(id)?.parent_id;
  while (cur && byId.has(cur) && !out.includes(cur)) {
    out.push(cur);
    cur = byId.get(cur)!.parent_id;
  }
  return out;
}

/** Particles whose name has `query` in it (names that start with it first), each with where it sits ("Physics / Quantum"). */
export function searchParticles(nodes: GraphNode[], query: string, max = 30): (GraphNode & { where: string })[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const starts = (n: GraphNode) => (n.title.toLowerCase().startsWith(q) ? 0 : 1);
  return nodes
    .filter((n) => n.title.toLowerCase().includes(q))
    .sort((a, b) => starts(a) - starts(b) || a.title.localeCompare(b.title))
    .slice(0, max)
    .map((n) => ({ ...n, where: ancestorIds(nodes, n.id).reverse().map((id) => byId.get(id)!.title).join(" / ") }));
}
