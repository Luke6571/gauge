import type { SupabaseClient } from "@supabase/supabase-js";
import { toPlainText } from "@/components/editor/plain-text";
import { releaseFiles } from "@/lib/files";
import { extractLinks, syncTextLinks } from "@/lib/links";
import { PAGE_CHANGED } from "@/lib/page-changed";
import { glimpseOf, lineWith, wordsOf, type Glimpse, type Piece } from "@/lib/glimpse";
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
  // Insert, or hand back the note another request just made (a link's prefetch and the click can both open it):
  // one statement, so there is nothing to read back that might not show yet. Only node_id is "updated", so nothing changes.
  const made = await sb.from("notes").upsert({ node_id: nodeId }, { onConflict: "node_id" }).select().single();
  if (made.error) throw made.error;
  return made.data as Note;
}

/** For "Link to page": pages whose title matches, then headings (sections) whose text matches. */
export async function searchLinkTargets(sb: SupabaseClient, query: string, excludeId?: string, limit = 12): Promise<LinkTarget[]> {
  const q = query.trim().replace(/[%_]/g, "");
  // Fields connect only through their particles, so they are never something words point at.
  let pageQuery = sb.from("nodes").select("id, title, level").neq("level", "field").order("title").limit(limit);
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
    .filter((r) => byId.has(r.node_id) && byId.get(r.node_id)!.level !== "field")
    .map((r) => ({ nodeId: r.node_id, nodeTitle: byId.get(r.node_id)!.title, level: byId.get(r.node_id)!.level, blockId: r.block_id, heading: r.heading }));
  return [...pages, ...sections].slice(0, limit);
}

export type NoteHit = { nodeId: string; line: Piece[] };

/** Notes that say every word of `query`, each with the line that says most of them. */
export async function searchInNotes(sb: SupabaseClient, query: string, limit = 6): Promise<NoteHit[]> {
  const words = wordsOf(query.replace(/[%_\\]/g, " "));
  if (!words.length) return [];
  let q = sb.from("notes").select("node_id, plain_text").limit(150);
  for (const w of words) q = q.ilike("plain_text", `%${w}%`);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as { node_id: string; plain_text: string }[])
    .map((r) => ({ nodeId: r.node_id, found: lineWith(r.plain_text, words) }))
    .filter((r) => r.found)
    .sort((a, b) => b.found!.hits - a.found!.hits)
    .slice(0, limit)
    .map((r) => ({ nodeId: r.nodeId, line: r.found!.line }));
}

/** The start of a particle's note, for a preview; empty if it has none. */
export async function glimpse(sb: SupabaseClient, nodeId: string): Promise<Glimpse> {
  const { data, error } = await sb.from("notes").select("plain_text").eq("node_id", nodeId).maybeSingle();
  if (error) throw error;
  return glimpseOf((data as { plain_text?: string } | null)?.plain_text ?? "");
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
  if (note) await syncTextLinks(sb, (note as { node_id: string }).node_id, extractLinks(content));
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

/** Replace a particle's note from the server (tidy-ups, repairs): plain text and interactions follow. */
export async function writeNote(sb: SupabaseClient, nodeId: string, content: unknown[]): Promise<void> {
  const page = await getPage(sb, nodeId);
  await saveNote(sb, page.id, content, toPlainText(content as never));
}
