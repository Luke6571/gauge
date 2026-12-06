import type { SupabaseClient } from "@supabase/supabase-js";
import { releaseFiles } from "@/lib/files";
import type { GraphNode, NodeLevel, StoredFile } from "@/lib/types";

import { allowedChildLevels, childLevel, LEVELS } from "@/lib/levels";
import { FONTS, type FontId } from "@/lib/theme";
import { cleanSymbol } from "@/lib/symbol";
import { kindOfLevel, kindsUnder, levelOf, type ParticleKind } from "@/lib/particles";

export type { NodeLevel };
export { childLevel };

async function getNode(sb: SupabaseClient, id: string): Promise<GraphNode> {
  const { data, error } = await sb.from("nodes").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("That particle no longer exists");
  return data as GraphNode;
}

export async function createNode(
  sb: SupabaseClient,
  input: { title: string; parentId?: string | null; level?: NodeLevel },
): Promise<GraphNode> {
  const title = input.title.trim();
  if (!title) throw new Error("A title is required");
  let level: NodeLevel = "field";
  if (input.parentId) {
    const parent = await getNode(sb, input.parentId);
    const next = childLevel(parent.level);
    if (!next) throw new Error("Neutrinos cannot hold other particles");
    level = input.level ?? next;
    if (!allowedChildLevels(parent.level).includes(level)) throw new Error(`A ${level} cannot sit under a ${parent.level}`);
  }
  const { data, error } = await sb
    .from("nodes")
    .insert({ title, level, parent_id: input.parentId ?? null })
    .select()
    .single();
  if (error) throw error;
  return data as GraphNode;
}

export type NewParticle = {
  title: string;
  parentId: string | null;
  kind: ParticleKind;
  description?: string | null;
  colour?: string | null;
  x?: number;
  y?: number;
};

const clean = (t: string | null | undefined) => (t?.trim() ? t.trim() : null);

/** Create a particle of `kind` under `parentId`; a field may carry a colour; a spot on the map pins it there. */
export async function createParticle(sb: SupabaseClient, input: NewParticle): Promise<GraphNode> {
  const title = input.title.trim();
  if (!title) throw new Error("A name is required");
  const parent = input.parentId ? await getNode(sb, input.parentId) : null;
  if (!kindsUnder(parent ? kindOfLevel(parent.level) : null).includes(input.kind)) throw new Error(`A ${input.kind} can't go there`);
  const placed = input.x !== undefined && input.y !== undefined;
  const { data, error } = await sb
    .from("nodes")
    .insert({
      title,
      level: levelOf(input.kind),
      parent_id: parent?.id ?? null,
      description: clean(input.description),
      colour: input.kind === "field" ? (input.colour ?? null) : null,
      ...(placed ? { x: input.x, y: input.y, pinned: true } : {}),
    })
    .select()
    .single();
  if (error) throw error;
  return data as GraphNode;
}

export type NodePatch = { description?: string | null; symbol?: string | null; colour?: string | null; font?: FontId; hidden?: boolean };

/** Change a particle's description, symbol, colour and fonts (fields) or whether it is hidden from the map (fields). */
export async function updateNode(
  sb: SupabaseClient,
  id: string,
  patch: NodePatch,
): Promise<void> {
  const row: Record<string, unknown> = { ...patch };
  if ("description" in patch) row.description = clean(patch.description);
  if ("symbol" in patch) row.symbol = cleanSymbol(patch.symbol);
  if (patch.colour != null && !/^#[0-9a-fA-F]{6}$/.test(patch.colour)) throw new Error("Pick a colour like #4FC3E0");
  if (patch.font !== undefined && !FONTS.some((f) => f.id === patch.font)) throw new Error("There is no such font");
  const { error } = await sb.from("nodes").update(row).eq("id", id);
  if (error) throw error;
}

export async function listChildren(sb: SupabaseClient, parentId: string | null): Promise<GraphNode[]> {
  const q = sb.from("nodes").select("*");
  const { data, error } = await (parentId ? q.eq("parent_id", parentId) : q.is("parent_id", null)).order("title");
  if (error) throw error;
  return (data ?? []) as GraphNode[];
}

export async function getNodeWithAncestors(sb: SupabaseClient, id: string): Promise<{ node: GraphNode; ancestors: GraphNode[] }> {
  const node = await getNode(sb, id);
  const ancestors: GraphNode[] = [];
  let parentId = node.parent_id;
  while (parentId && ancestors.length < LEVELS.length) {
    const parent = await getNode(sb, parentId);
    ancestors.unshift(parent);
    parentId = parent.parent_id;
  }
  return { node, ancestors };
}

export async function renameNode(sb: SupabaseClient, id: string, title: string): Promise<void> {
  const clean = title.trim();
  if (!clean) throw new Error("A title is required");
  const { error } = await sb.from("nodes").update({ title: clean }).eq("id", id);
  if (error) throw error;
}

/** Everything inside a particle, at any depth: each one after what holds it. */
export async function listInside(sb: SupabaseClient, id: string): Promise<Pick<GraphNode, "id" | "title">[]> {
  const found: Pick<GraphNode, "id" | "title">[] = [];
  let parents = [id];
  while (parents.length) {
    const { data, error } = await sb.from("nodes").select("id, title").in("parent_id", parents).order("title");
    if (error) throw error;
    const kids = (data ?? []) as Pick<GraphNode, "id" | "title">[];
    found.push(...kids);
    parents = kids.map((k) => k.id);
  }
  return found;
}

/** What a delete would take: the particle's name and everything inside it. */
export async function whatGoes(sb: SupabaseClient, id: string) {
  return { title: (await getNode(sb, id)).title, inside: await listInside(sb, id) };
}

/** Delete a particle and what's inside it: only what the user was shown and agreed to (`agreed`). */
export async function deleteNode(sb: SupabaseClient, id: string, agreed: string[] = []): Promise<void> {
  const inside = await listInside(sb, id);
  if (inside.some((n) => !agreed.includes(n.id))) throw new Error("Something new is inside it. Check the list and try again");
  // Deepest first: the database won't delete a particle that still holds others.
  for (const n of inside.reverse()) await deleteOne(sb, n.id);
  await deleteOne(sb, id);
}

async function deleteOne(sb: SupabaseClient, id: string): Promise<void> {
  const { data: notes } = await sb.from("notes").select("id").eq("node_id", id);
  const noteIds = (notes ?? []).map((n: { id: string }) => n.id);
  const { data: nodeFiles } = await sb.from("files").select("id, bucket, key").eq("node_id", id);
  const { data: noteFiles } = noteIds.length
    ? await sb.from("files").select("id, bucket, key").in("note_id", noteIds)
    : { data: [] };
  // Files other pages still show (copied blocks) are handed over instead of deleted.
  await releaseFiles(sb, [...(nodeFiles ?? []), ...(noteFiles ?? [])] as StoredFile[], noteIds[0] ?? null);

  const { error } = await sb.from("nodes").delete().eq("id", id);
  if (error) throw error;
}

/** Put a field's hadrons and leptons in the order given (sort_order 0, 1, 2, …). */
export async function setOrder(sb: SupabaseClient, parentId: string, ids: string[]): Promise<void> {
  const { data, error } = await sb.from("nodes").select("id").eq("parent_id", parentId);
  if (error) throw error;
  const mine = new Set(((data ?? []) as { id: string }[]).map((r) => r.id));
  if (!ids.every((id) => mine.has(id))) throw new Error("Those aren’t all in one field");
  for (const [i, id] of ids.entries()) {
    const { error: e } = await sb.from("nodes").update({ sort_order: i }).eq("id", id);
    if (e) throw e;
  }
}
