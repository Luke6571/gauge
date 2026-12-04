import type { SupabaseClient } from "@supabase/supabase-js";
import { releaseFiles } from "@/lib/files";
import { extractLinks, syncMentionLinks } from "@/lib/links";
import { PAGE_CHANGED } from "@/lib/page-changed";
import type { GraphNode, NodeLevel, Note, StoredFile } from "@/lib/types";

export type LinkTarget = { nodeId: string; nodeTitle: string; level: NodeLevel; blockId: string; heading: string };

/** The single page (document) of a node, created on first visit. */
export async function getPage(sb: SupabaseClient, nodeId: string): Promise<Note> {
  const { data, error } = await sb.from("notes").select("*").eq("node_id", nodeId).maybeSingle();
  if (error) throw error;
  if (data) return data as Note;
  const { data: node, error: nodeErr } = await sb.from("nodes").select("level").eq("id", nodeId).maybeSingle();
  if (nodeErr) throw nodeErr;
  if ((node as { level?: string } | null)?.level === "field") throw new Error("Fields hold particles, not notes");
  return createNote(sb, nodeId);
}

/** Pages that link here (approved in-text links only), with the phrase they used. */
export async function listBacklinks(sb: SupabaseClient, nodeId: string): Promise<{ id: string; title: string; text: string }[]> {
  const { data, error } = await sb.from("links").select("source_id, evidence").eq("target_id", nodeId).eq("status", "approved");
  if (error) throw error;
  const rows = (data ?? []) as { source_id: string; evidence: { text?: string } | null }[];
  if (!rows.length) return [];
  const { data: sources, error: srcErr } = await sb.from("nodes").select("id, title").in("id", rows.map((r) => r.source_id));
  if (srcErr) throw srcErr;
  const titles = new Map(((sources ?? []) as { id: string; title: string }[]).map((n) => [n.id, n.title]));
  return rows
    .filter((r) => titles.has(r.source_id))
    .map((r) => ({ id: r.source_id, title: titles.get(r.source_id)!, text: r.evidence?.text ?? "" }));
}

/** For "Link to page": pages whose title matches, then headings (sections) whose text matches. */
export async function searchLinkTargets(sb: SupabaseClient, query: string, excludeId?: string, limit = 12): Promise<LinkTarget[]> {
  const q = query.trim().replace(/[%_]/g, "");
  let pageQuery = sb.from("nodes").select("id, title, level").order("title").limit(limit);
  if (q) pageQuery = pageQuery.ilike("title", `%${q}%`);
  if (excludeId) pageQuery = pageQuery.neq("id", excludeId);
  const { data: pageRows, error } = await pageQuery;
  if (error) throw error;
  const pages: LinkTarget[] = ((pageRows ?? []) as GraphNode[]).map((n) => ({
    nodeId: n.id,
    nodeTitle: n.title,
    level: n.level,
    blockId: "",
    heading: "",
  }));
  if (!q) return pages;

  const { data: hits, error: hErr } = await sb.rpc("search_headings", { q, exclude_node: excludeId ?? null, lim: limit });
  if (hErr) throw hErr;
  const headingRows = (hits ?? []) as { node_id: string; block_id: string; heading: string }[];
  const ids = [...new Set(headingRows.map((r) => r.node_id))];
  const { data: owners, error: oErr } = ids.length
    ? await sb.from("nodes").select("id, title, level").in("id", ids)
    : { data: [], error: null };
  if (oErr) throw oErr;
  const byId = new Map(((owners ?? []) as GraphNode[]).map((n) => [n.id, n]));
  const sections: LinkTarget[] = headingRows
    .filter((r) => byId.has(r.node_id))
    .map((r) => ({ nodeId: r.node_id, nodeTitle: byId.get(r.node_id)!.title, level: byId.get(r.node_id)!.level, blockId: r.block_id, heading: r.heading }));
  return [...pages, ...sections].slice(0, limit);
}

export async function getNotes(sb: SupabaseClient, nodeId: string): Promise<Note[]> {
  const { data, error } = await sb.from("notes").select("*").eq("node_id", nodeId).order("created_at");
  if (error) throw error;
  return (data ?? []) as Note[];
}

export async function createNote(sb: SupabaseClient, nodeId: string): Promise<Note> {
  const { data, error } = await sb.from("notes").insert({ node_id: nodeId, content: [], plain_text: "" }).select().single();
  if (error) throw error;
  return data as Note;
}

/** Files uploaded less than this long ago are never purged: the editor may not have saved their block yet. */
export const ATTACHMENT_GRACE_MS = 5 * 60_000;
const FILE_URL = /\/api\/files\/([0-9a-f-]{36})/g;

export { PAGE_CHANGED };

/**
 * Save a page. With `expectedUpdatedAt` (the version the editor loaded), refuses if the page was saved since,
 * so an open tab can't silently undo a link accepted elsewhere. Returns the new version stamp.
 */
export async function saveNote(
  sb: SupabaseClient,
  id: string,
  content: unknown[],
  plainText: string,
  expectedUpdatedAt?: string,
): Promise<{ updatedAt: string }> {
  const updatedAt = new Date().toISOString();
  let q = sb.from("notes").update({ content, plain_text: plainText, updated_at: updatedAt }).eq("id", id);
  if (expectedUpdatedAt) q = q.eq("updated_at", expectedUpdatedAt);
  const { data: saved, error } = await q.select("id");
  if (error) throw error;
  if (expectedUpdatedAt && !saved?.length) throw new Error(PAGE_CHANGED);
  const { data: note } = await sb.from("notes").select("node_id").eq("id", id).maybeSingle();
  if (note) await syncMentionLinks(sb, (note as { node_id: string }).node_id, extractLinks(content));
  await purgeUnreferenced(sb, id, content);
  return { updatedAt };
}

/** Images deleted from a note shouldn't keep occupying (invisible) storage. */
async function purgeUnreferenced(sb: SupabaseClient, noteId: string, content: unknown[]): Promise<void> {
  const referenced = new Set([...JSON.stringify(content).matchAll(FILE_URL)].map((m) => m[1]));
  const cutoff = new Date(Date.now() - ATTACHMENT_GRACE_MS).toISOString();
  const { data, error } = await sb.from("files").select("id, bucket, key").eq("note_id", noteId).lt("created_at", cutoff);
  if (error) throw error;
  const stale = ((data ?? []) as StoredFile[]).filter((f) => !referenced.has(f.id));
  await releaseFiles(sb, stale, noteId);
}

export async function deleteNote(sb: SupabaseClient, id: string): Promise<void> {
  const { data: files } = await sb.from("files").select("id, bucket, key").eq("note_id", id);
  await releaseFiles(sb, (files ?? []) as StoredFile[], id);
  const { error } = await sb.from("notes").delete().eq("id", id);
  if (error) throw error;
}
