import type { SupabaseClient } from "@supabase/supabase-js";
import { everyRow } from "./every-row";
import { freshness, isDecaying } from "./halflife";
import { syncTextLinks } from "./links";
import { deleteNote } from "./notes";
import { byOrder } from "./order";
import type { ParticleKind } from "./particles";

export { byOrder };

type Row = { id: string; title: string; level: string; parent_id: string | null; sort_order: number | null };


async function childrenOf(sb: SupabaseClient, ids: string[]): Promise<Row[]> {
  if (!ids.length) return [];
  const { data, error } = await sb.from("nodes").select("id, title, level, parent_id, sort_order").in("parent_id", ids);
  if (error) throw error;
  return (data ?? []) as Row[];
}

/** One line of a field's outline: a particle and what it holds. */
export type OutlineItem = { id: string; title: string; kind: ParticleKind; children: OutlineItem[] };

export type FieldContents = {
  hadrons: { id: string; title: string; quarks: number }[];
  leptons: { id: string; title: string }[];
  counts: { hadrons: number; quarks: number; leptons: number; neutrinos: number };
  /** Everything in the field, under whatever holds it: hadrons (quarks, then their own neutrinos), then leptons. */
  outline: OutlineItem[];
};

/** What a field holds: its hadrons (with quark counts) and leptons in the chosen order, and how many of each kind. */
export async function fieldContents(sb: SupabaseClient, fieldId: string): Promise<FieldContents> {
  const top = (await childrenOf(sb, [fieldId])).sort(byOrder);
  const hadrons = top.filter((n) => n.level === "topic");
  const leptons = top.filter((n) => n.level === "concept");
  const inHadrons = (await childrenOf(sb, hadrons.map((h) => h.id))).sort(byOrder);
  const quarks = inHadrons.filter((n) => n.level === "concept");
  const neutrinos = [...inHadrons.filter((n) => n.level === "detail"), ...(await childrenOf(sb, [...quarks, ...leptons].map((n) => n.id)))].sort(byOrder);
  const leaf = (n: Row, kind: ParticleKind, children: OutlineItem[] = []): OutlineItem => ({ id: n.id, title: n.title, kind, children });
  const neutrinosOf = (id: string) => neutrinos.filter((n) => n.parent_id === id).map((n) => leaf(n, "neutrino"));
  return {
    hadrons: hadrons.map((h) => ({ id: h.id, title: h.title, quarks: quarks.filter((q) => q.parent_id === h.id).length })),
    leptons: leptons.map((l) => ({ id: l.id, title: l.title })),
    counts: { hadrons: hadrons.length, quarks: quarks.length, leptons: leptons.length, neutrinos: neutrinos.length },
    outline: [
      ...hadrons.map((h) =>
        leaf(h, "hadron", [...quarks.filter((q) => q.parent_id === h.id).map((q) => leaf(q, "quark", neutrinosOf(q.id))), ...neutrinosOf(h.id)]),
      ),
      ...leptons.map((l) => leaf(l, "lepton", neutrinosOf(l.id))),
    ],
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

export type FieldCard = {
  id: string;
  title: string;
  description: string | null;
  colour: string | null;
  hidden: boolean;
  counts: FieldContents["counts"];
  /** Its hadrons (with their quarks) and leptons, in order. `old`: decaying. */
  kids: { id: string; title: string; kind: "hadron" | "lepton"; old: boolean; quarks: { id: string; title: string; old: boolean }[] }[];
};

/** Every field, in order, with what it holds (one query). With `decayAt`, particles that have decayed by then are `old`. */
export async function universe(sb: SupabaseClient, decayAt: Date | null = null): Promise<FieldCard[]> {
  const { data, error } = await everyRow(() => sb.from("nodes").select("id, title, level, parent_id, sort_order, description, colour, hidden, excited_at"));
  if (error) throw error;
  const rows = (data ?? []) as (Row & { description: string | null; colour: string | null; hidden: boolean | null; excited_at?: string | null })[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fieldOf = (r: Row): string | null => {
    let cur: Row | undefined = r;
    for (let i = 0; cur && i < 5; i++) {
      if (cur.level === "field") return cur.id;
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
    return null;
  };
  const old = (r: (typeof rows)[number]) => !!decayAt && !!r.excited_at && isDecaying(freshness(r.excited_at, decayAt));
  const within = (id: string) => rows.filter((r) => r.parent_id === id).sort(byOrder);
  const cards = new Map<string, FieldCard>();
  for (const f of rows.filter((r) => r.level === "field").sort(byOrder)) {
    cards.set(f.id, {
      id: f.id,
      title: f.title,
      description: f.description ?? null,
      colour: f.colour ?? null,
      hidden: !!f.hidden,
      counts: { hadrons: 0, quarks: 0, leptons: 0, neutrinos: 0 },
      kids: within(f.id).flatMap((k) =>
        k.level === "topic" || k.level === "concept"
          ? [
              {
                id: k.id,
                title: k.title,
                kind: k.level === "topic" ? ("hadron" as const) : ("lepton" as const),
                old: old(k),
                quarks: k.level === "topic" ? within(k.id).filter((q) => q.level === "concept").map((q) => ({ id: q.id, title: q.title, old: old(q) })) : [],
              },
            ]
          : [],
      ),
    });
  }
  for (const r of rows) {
    const card = cards.get(fieldOf(r) ?? "");
    if (!card || r.level === "field") continue;
    if (r.level === "topic") card.counts.hadrons++;
    else if (r.level === "detail") card.counts.neutrinos++;
    else if (byId.get(r.parent_id ?? "")?.level === "field") card.counts.leptons++;
    else card.counts.quarks++;
  }
  return [...cards.values()];
}

/** Delete a field's old note, with the links its text made and the AI's pending ideas from it (hand-made links stay). */
export async function deleteLegacyFieldNote(sb: SupabaseClient, fieldId: string): Promise<void> {
  const legacy = await legacyFieldNote(sb, fieldId);
  if (!legacy) return;
  await deleteNote(sb, legacy.noteId);
  await syncTextLinks(sb, fieldId, []);
  const { error } = await sb.from("links").delete().eq("source_id", fieldId).eq("status", "suggested");
  if (error) throw error;
}

export type ConnectedField = { id: string; title: string; colour: string | null; count: number };

/** The fields this one interacts with most (Higgs): every approved interaction between something in it and something in another field. */
export async function connectedFields(sb: SupabaseClient, fieldId: string, limit = 3): Promise<ConnectedField[]> {
  const [n, l] = await Promise.all([
    everyRow(() => sb.from("nodes").select("id, title, level, parent_id, colour")),
    everyRow(() => sb.from("links").select("source_id, target_id, status").eq("status", "approved").eq("origin", "text")),
  ]);
  if (n.error) throw n.error;
  if (l.error) throw l.error;
  const rows = (n.data ?? []) as (Row & { colour: string | null })[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const fieldOf = (id: string): string | null => {
    let cur = byId.get(id);
    for (let i = 0; cur && cur.level !== "field" && i < 5; i++) cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    return cur?.level === "field" ? cur.id : null;
  };
  const counts = new Map<string, number>();
  for (const link of (l.data ?? []) as { source_id: string; target_id: string }[]) {
    const a = fieldOf(link.source_id), b = fieldOf(link.target_id);
    const other = a === fieldId ? b : b === fieldId ? a : null;
    if (other && other !== fieldId) counts.set(other, (counts.get(other) ?? 0) + 1);
  }
  return [...counts]
    .map(([id, count]) => ({ id, title: byId.get(id)!.title, colour: byId.get(id)!.colour ?? null, count }))
    .sort((x, y) => y.count - x.count || x.title.localeCompare(y.title))
    .slice(0, limit);
}
