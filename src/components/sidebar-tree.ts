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
    list.sort((a, b) => {
      const ao = a.sort_order ?? null, bo = b.sort_order ?? null;
      if (ao !== bo) {
        if (ao === null) return 1;
        if (bo === null) return -1;
        return ao - bo;
      }
      return a.title.localeCompare(b.title);
    });
    list.forEach((i) => sort(i.children));
  };
  sort(roots);
  return roots;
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
