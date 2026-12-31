import type { SupabaseClient } from "@supabase/supabase-js";
import { everyRow } from "./every-row";
import { extractLinks } from "./links";
import { ensureNeutrinoLines, highlightedIds, highlightLine, notHighlightedIn, type Block } from "./note-blocks";
import { getPage, writeNote } from "./notes";
import type { NodeLevel } from "./types";

/** One-off clean-up for the rule "every interaction comes from words". */
export type HandMade = { id: string; source: { id: string; title: string }; target: { id: string; title: string }; fieldSource: boolean };
export type Tidy = {
  handMade: HandMade[];
  fieldWords: { sourceId: string; sourceTitle: string; fieldTitle: string }[];
  wordlessNeutrinos: number;
};

type NodeRow = { id: string; title: string; level: NodeLevel; parent_id: string | null; is_sample?: boolean | null };
type LinkRow = { id: string; source_id: string; target_id: string; status: string; origin: string | null };

async function load(sb: SupabaseClient) {
  const [n, l, t] = await Promise.all([
    everyRow(() => sb.from("nodes").select("id, title, level, parent_id, is_sample")),
    everyRow(() => sb.from("links").select("id, source_id, target_id, status, origin").eq("status", "approved")),
    everyRow(() => sb.from("notes").select("node_id, content")),
  ]);
  for (const r of [n, l, t]) if (r.error) throw r.error;
  const nodes = new Map(((n.data ?? []) as NodeRow[]).map((r) => [r.id, r]));
  const notes = new Map(((t.data ?? []) as { node_id: string; content: unknown[] | null }[]).map((r) => [r.node_id, r.content ?? []]));
  return { nodes, links: (l.data ?? []) as LinkRow[], notes };
}

function neutrinosByParent(nodes: Map<string, NodeRow>) {
  const byParent = new Map<string, { id: string; title: string }[]>();
  for (const n of nodes.values()) if (n.level === "detail" && n.parent_id) (byParent.get(n.parent_id) ?? byParent.set(n.parent_id, []).get(n.parent_id)!).push({ id: n.id, title: n.title });
  return byParent;
}

/** What still needs tidying. Adds any text rows the words are missing first (one read of every note). */
export async function tidyState(sb: SupabaseClient): Promise<Tidy> {
  const loaded = await load(sb);
  const { nodes, notes } = loaded;
  const links = [...loaded.links, ...(await backfillFrom(sb, loaded.links, notes))];
  const words = (id: string) => highlightedIds(notes.get(id) ?? []);
  const handMade: HandMade[] = [];
  const fieldWords: Tidy["fieldWords"] = [];
  for (const l of links) {
    const source = nodes.get(l.source_id), target = nodes.get(l.target_id);
    if (!source || !target || source.is_sample) continue;
    if (l.origin === "text") {
      if (target.level === "field") fieldWords.push({ sourceId: source.id, sourceTitle: source.title, fieldTitle: target.title });
      continue;
    }
    if (words(source.id).has(target.id)) continue;
    handMade.push({ id: l.id, source: { id: source.id, title: source.title }, target: { id: target.id, title: target.title }, fieldSource: source.level === "field" });
  }
  handMade.sort((a, b) => Number(a.fieldSource) - Number(b.fieldSource) || a.source.title.localeCompare(b.source.title));
  const wordlessNeutrinos = [...neutrinosByParent(nodes)].reduce(
    (sum, [parentId, list]) => sum + notHighlightedIn(list, [notes.get(parentId) ?? [], ...list.map((n) => notes.get(n.id) ?? [])]).length,
    0,
  );
  return { handMade, fieldWords, wordlessNeutrinos };
}

async function rows(sb: SupabaseClient, ids: string[]): Promise<LinkRow[]> {
  if (!ids.length) return [];
  const { data, error } = await sb.from("links").select("id, source_id, target_id, status, origin").in("id", ids);
  if (error) throw error;
  return ((data ?? []) as LinkRow[]).filter((r) => r.origin !== "text");
}

/** Each hand-made interaction becomes "See also: {other}" at the end of its source note (the words now make it). */
export async function turnIntoWords(sb: SupabaseClient, ids: string[]): Promise<void> {
  const { nodes } = await load(sb);
  const list = await rows(sb, ids);
  if (list.some((r) => nodes.get(r.source_id)?.level === "field")) throw new Error("Fields have no text: delete those instead");
  for (const r of list) {
    const target = nodes.get(r.target_id);
    if (!target) continue;
    // The hand-made row goes first; the words written below get their own text row.
    const { error } = await sb.from("links").delete().eq("id", r.id);
    if (error) throw error;
    const page = await getPage(sb, r.source_id);
    await writeNote(sb, r.source_id, [...(page.content as unknown[]), highlightLine("See also: ", target)]);
  }
}

/** Delete hand-made or AI interactions (never ones the words make). */
export async function deleteHandMade(sb: SupabaseClient, ids: string[]): Promise<void> {
  const list = await rows(sb, ids);
  if (!list.length) return;
  const { error } = await sb.from("links").delete().in("id", list.map((r) => r.id));
  if (error) throw error;
}

/** Words pointing at a field become plain words: fields connect only through their particles. */
export async function unlinkFieldWords(sb: SupabaseClient): Promise<void> {
  const { nodes, notes } = await load(sb);
  const isField = (id: string) => nodes.get(id)?.level === "field";
  for (const [nodeId, content] of notes) {
    if (![...highlightedIds(content)].some(isField)) continue;
    const unwrap = (items: unknown): unknown =>
      Array.isArray(items)
        ? items.flatMap((i: { type?: string; props?: { targetId?: string }; content?: unknown }) =>
            i.type === "nodeLink" && isField(String(i.props?.targetId ?? "")) ? ((i.content as unknown[]) ?? []) : [i],
          )
        : items;
    const fixBlock = (b: Block): Block => {
      let content: unknown = b.content;
      if (Array.isArray(content)) content = unwrap(content);
      else if (content && typeof content === "object" && "rows" in (content as object)) {
        const t = content as { rows: { cells: unknown[] }[] };
        content = { ...t, rows: t.rows.map((r) => ({ ...r, cells: r.cells.map((c) => (Array.isArray(c) ? unwrap(c) : { ...(c as object), content: unwrap((c as { content?: unknown }).content) })) })) };
      }
      return { ...b, content, children: b.children?.map(fixBlock) };
    };
    await writeNote(sb, nodeId, (content as Block[]).map(fixBlock));
  }
}

/** Each neutrino with no words in its parent's note gets a line at the end of that note. */
export async function attachWordlessNeutrinos(sb: SupabaseClient): Promise<void> {
  const { nodes, notes } = await load(sb);
  for (const [parentId, list] of neutrinosByParent(nodes)) {
    const page = await getPage(sb, parentId);
    const r = ensureNeutrinoLines(page.content as unknown[], notHighlightedIn(list, list.map((n) => notes.get(n.id) ?? [])));
    if (r.changed) await writeNote(sb, parentId, r.content);
  }
}

/** A particle's own neutrinos that may need a line in its note: those not highlighted in a sibling neutrino's note. */
export async function neutrinosNeedingLines<T extends { id: string }>(sb: SupabaseClient, neutrinos: T[]): Promise<T[]> {
  if (!neutrinos.length) return neutrinos;
  const { data, error } = await sb.from("notes").select("content").in("node_id", neutrinos.map((n) => n.id));
  if (error) throw error;
  return notHighlightedIn(neutrinos, ((data ?? []) as { content: unknown[] | null }[]).map((r) => r.content ?? []));
}

/**
 * Words written where a hand-made or AI interaction already joined the pair (either way round) got no text
 * row before round 5: add the missing ones. Works on data already loaded, so the home page reads notes once.
 */
async function backfillFrom(sb: SupabaseClient, links: LinkRow[], notes: Map<string, unknown[]>): Promise<LinkRow[]> {
  const has = new Set(links.filter((l) => l.origin === "text").map((l) => `${l.source_id}>${l.target_id}`));
  const missing = new Map<string, { source_id: string; target_id: string; text: string; blockId: string; targetBlockId: string }>();
  for (const l of links) {
    if (l.origin === "text") continue;
    for (const [from, to] of [[l.source_id, l.target_id], [l.target_id, l.source_id]]) {
      const key = `${from}>${to}`;
      if (has.has(key) || missing.has(key)) continue;
      const words = extractLinks(notes.get(from) ?? []).find((w) => w.targetId === to);
      if (words) missing.set(key, { source_id: from, target_id: to, text: words.text, blockId: words.blockId, targetBlockId: words.targetBlockId });
    }
  }
  if (!missing.size) return [];
  const { data: type, error: typeErr } = await sb.from("link_types").select("id").eq("name", "mentions").maybeSingle();
  if (typeErr) throw typeErr;
  if (!type) throw new Error("Link type 'mentions' is missing; run migrations");
  const rows = [...missing.values()].map(({ source_id, target_id, text, blockId, targetBlockId }) => ({
    source_id, target_id, type_id: (type as { id: string }).id, status: "approved", origin: "text", evidence: { text, blockId, targetBlockId },
  }));
  const { error } = await sb.from("links").insert(rows);
  if (error) throw error;
  return rows.map((r, i) => ({ id: `backfilled-${i}`, source_id: r.source_id, target_id: r.target_id, status: "approved", origin: "text" }));
}

export async function backfillTextLinks(sb: SupabaseClient): Promise<{ added: number }> {
  const { links, notes } = await load(sb);
  return { added: (await backfillFrom(sb, links, notes)).length };
}
