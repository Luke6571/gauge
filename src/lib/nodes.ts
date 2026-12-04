import type { SupabaseClient } from "@supabase/supabase-js";
import { releaseFiles } from "@/lib/files";
import type { GraphNode, NodeLevel, StoredFile } from "@/lib/types";

import { allowedChildLevels, childLevel, LEVELS } from "@/lib/levels";

export type { NodeLevel };
export { childLevel };

async function getNode(sb: SupabaseClient, id: string): Promise<GraphNode> {
  const { data, error } = await sb.from("nodes").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Node not found");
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
    if (!next) throw new Error("Details cannot have children");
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

export async function deleteNode(sb: SupabaseClient, id: string): Promise<void> {
  const { data: kids, error: kidsErr } = await sb.from("nodes").select("id").eq("parent_id", id).limit(1);
  if (kidsErr) throw kidsErr;
  if (kids?.length) throw new Error("Move or delete its children first");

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
