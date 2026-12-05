import { extractLinks } from "./links";

/** A loose BlockNote block, as stored in a note's JSON. */
export type Block = { id?: string; type: string; props?: Record<string, unknown>; content?: unknown; children?: Block[] };

const text = (t: string) => ({ type: "text", text: t, styles: {} });

/** A paragraph: `prefix` then the target's name as highlighted words pointing at it. */
export function highlightLine(prefix: string, target: { id: string; title: string }): Block {
  const words = { type: "nodeLink", props: { targetId: target.id, targetBlockId: "", label: target.title }, content: [text(target.title)] };
  return { type: "paragraph", props: {}, content: prefix ? [text(prefix), words] : [words], children: [] };
}

/** A quark shown inside its hadron's note. */
export const pageBlock = (nodeId: string): Block => ({ type: "particlePage", props: { nodeId }, children: [] });

/** Every particle the note's words point at. */
export const highlightedIds = (content: unknown[]): Set<string> => new Set(extractLinks(content).map((l) => l.targetId));

/** The quarks shown as blocks, in order (nested blocks too). */
export function pageBlockIds(content: unknown[]): string[] {
  const out: string[] = [];
  const walk = (list: Block[]) => {
    for (const b of list) {
      if (b.type === "particlePage") out.push(String(b.props?.nodeId ?? ""));
      if (b.children?.length) walk(b.children);
    }
  };
  walk(content as Block[]);
  return out;
}

/** The neutrinos whose words are in none of `notes` (a neutrino made in a sibling's peek is highlighted there, not in the parent). */
export function notHighlightedIn<T extends { id: string }>(neutrinos: T[], notes: unknown[][]): T[] {
  const seen = new Set(notes.flatMap((n) => [...highlightedIds(n)]));
  return neutrinos.filter((n) => !seen.has(n.id));
}

/** Neutrinos with no words in the note get a line at the end, so they are never lost. */
export function ensureNeutrinoLines(content: unknown[], neutrinos: { id: string; title: string }[]): { content: unknown[]; changed: boolean } {
  const have = highlightedIds(content);
  const missing = neutrinos.filter((n) => !have.has(n.id));
  if (!missing.length) return { content, changed: false };
  return { content: [...content, ...missing.map((n) => highlightLine("", n))], changed: true };
}

/** Every quark of the hadron has exactly one block (missing ones at the end); blocks of quarks that left go. */
export function ensureQuarkBlocks(content: unknown[], quarkIds: string[]): { content: unknown[]; changed: boolean } {
  const keep = new Set(quarkIds);
  const seen = new Set<string>();
  let changed = false;
  const prune = (list: Block[]): Block[] =>
    list.flatMap((b) => {
      if (b.type === "particlePage") {
        const id = String(b.props?.nodeId ?? "");
        if (!keep.has(id) || seen.has(id)) {
          changed = true;
          return [];
        }
        seen.add(id);
      }
      if (!b.children?.length) return [b];
      const children = prune(b.children);
      return [children.length === b.children.length && children.every((c, i) => c === b.children![i]) ? b : { ...b, children }];
    });
  const pruned = prune(content as Block[]);
  const missing = quarkIds.filter((id) => !seen.has(id));
  if (!missing.length && !changed) return { content, changed: false };
  return { content: [...pruned, ...missing.map(pageBlock)], changed: true };
}
