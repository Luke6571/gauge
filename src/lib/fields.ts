import type { SupabaseClient } from "@supabase/supabase-js";

type Row = { id: string; title: string; level: string; parent_id: string | null; sort_order: number | null };

/** Chosen order first (unordered last), then by name: the order of particles everywhere they are listed. */
export const byOrder = (a: { title: string; sort_order?: number | null }, b: { title: string; sort_order?: number | null }) => {
  const ao = a.sort_order ?? null, bo = b.sort_order ?? null;
  if (ao !== bo) return ao === null ? 1 : bo === null ? -1 : ao - bo;
  return a.title.localeCompare(b.title);
};

async function childrenOf(sb: SupabaseClient, ids: string[]): Promise<Row[]> {
  if (!ids.length) return [];
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id, sort_order").in("parent_id", ids);
  if (error) throw error;
  return (data ?? []) as Row[];
}

export type FieldContents = {
  hadrons: { id: string; title: string; quarks: number }[];
  leptons: { id: string; title: string }[];
  counts: { hadrons: number; quarks: number; leptons: number; neutrinos: number };
};

/** What a field holds: its hadrons (with quark counts) and leptons in the chosen order, and how many of each kind. */
export async function fieldContents(sb: SupabaseClient, fieldId: string): Promise<FieldContents> {
  const top = (await childrenOf(sb, [fieldId])).sort(byOrder);
  const hadrons = top.filter((n) => n.level === "topic");
  const leptons = top.filter((n) => n.level === "concept");
  const quarks = await childrenOf(sb, hadrons.map((h) => h.id));
  const neutrinos = await childrenOf(sb, [...quarks, ...leptons].map((n) => n.id));
  return {
    hadrons: hadrons.map((h) => ({ id: h.id, title: h.title, quarks: quarks.filter((q) => q.parent_id === h.id).length })),
    leptons: leptons.map((l) => ({ id: l.id, title: l.title })),
    counts: { hadrons: hadrons.length, quarks: quarks.length, leptons: leptons.length, neutrinos: neutrinos.length },
  };
}

type Block = { type?: string; content?: unknown; children?: unknown[] };
const isBlank = (b: unknown) => {
  const block = b as Block;
  const empty = !block.content || (Array.isArray(block.content) && block.content.length === 0);
  return block.type === "paragraph" && empty && !block.children?.length;
};

export type LegacyFieldNote = { noteId: string; blocks: number; files: { id: string; name: string }[] };

/** A note left on a field from before fields became folders (null when there is none, or it is empty with no files). */
export async function legacyFieldNote(sb: SupabaseClient, fieldId: string): Promise<LegacyFieldNote | null> {
  const { data, error } = await sb.from("notes").select("id, content").eq("node_id", fieldId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const note = data as { id: string; content: unknown[] | null };
  const { data: files, error: fErr } = await sb.from("files").select("id, original_name").eq("note_id", note.id);
  if (fErr) throw fErr;
  const list = ((files ?? []) as { id: string; original_name: string }[]).map((f) => ({ id: f.id, name: f.original_name }));
  const blocks = (Array.isArray(note.content) ? note.content : []).filter((b) => !isBlank(b)).length;
  if (!blocks && !list.length) return null;
  return { noteId: note.id, blocks, files: list };
}
