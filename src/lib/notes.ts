import type { SupabaseClient } from "@supabase/supabase-js";
import { purgeFiles } from "@/lib/files";
import { extractLinks, syncMentionLinks } from "@/lib/links";
import type { GraphNode, NodeLevel, Note, StoredFile } from "@/lib/types";

export type LinkTarget = { nodeId: string; nodeTitle: string; level: NodeLevel; blockId: string; heading: string };

/** The single page (document) of a node, created on first visit. */
export async function getPage(sb: SupabaseClient, nodeId: string): Promise<Note> {
  const { data, error } = await sb.from("notes").select("*").eq("node_id", nodeId).maybeSingle();
  if (error) throw error;
  if (data) return data as Note;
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

type HeadingBlock = { id: string; type: string; content?: { type: string; text?: string }[]; children?: HeadingBlock[] };

function headings(blocks: HeadingBlock[]): { id: string; text: string }[] {
  return blocks.flatMap((b) => [
    ...(b.type === "heading" ? [{ id: b.id, text: (b.content ?? []).map((c) => c.text ?? "").join("") }] : []),
    ...headings(b.children ?? []),
  ]);
}

/** For the [[ menu: pages whose title matches, then headings (sections) whose text matches. */
export async function searchLinkTargets(sb: SupabaseClient, query: string, excludeId?: string, limit = 12): Promise<LinkTarget[]> {
  const q = query.trim().toLowerCase();
  const { data: nodeRows, error } = await sb.from("nodes").select("id, title, level").order("title");
  if (error) throw error;
  const nodes = ((nodeRows ?? []) as GraphNode[]).filter((n) => n.id !== excludeId);
  const byId = new Map(nodes.map((n) => [n.id, n]));

  const pages: LinkTarget[] = nodes
    .filter((n) => !q || n.title.toLowerCase().includes(q))
    .map((n) => ({ nodeId: n.id, nodeTitle: n.title, level: n.level, blockId: "", heading: "" }));

  const sections: LinkTarget[] = [];
  if (q) {
    const { data: notes, error: notesErr } = await sb.from("notes").select("node_id, content");
    if (notesErr) throw notesErr;
    for (const n of (notes ?? []) as { node_id: string; content: HeadingBlock[] }[]) {
      const node = byId.get(n.node_id);
      if (!node) continue;
      for (const h of headings(n.content ?? [])) {
        if (h.text.toLowerCase().includes(q)) {
          sections.push({ nodeId: node.id, nodeTitle: node.title, level: node.level, blockId: h.id, heading: h.text });
        }
      }
    }
  }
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

export async function saveNote(sb: SupabaseClient, id: string, content: unknown[], plainText: string): Promise<void> {
  const { error } = await sb
    .from("notes")
    .update({ content, plain_text: plainText, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
  const { data: note } = await sb.from("notes").select("node_id").eq("id", id).maybeSingle();
  if (note) await syncMentionLinks(sb, (note as { node_id: string }).node_id, extractLinks(content));
  await purgeUnreferenced(sb, id, content);
}

/** Images deleted from a note shouldn't keep occupying (invisible) storage. */
async function purgeUnreferenced(sb: SupabaseClient, noteId: string, content: unknown[]): Promise<void> {
  const referenced = new Set([...JSON.stringify(content).matchAll(FILE_URL)].map((m) => m[1]));
  const cutoff = new Date(Date.now() - ATTACHMENT_GRACE_MS).toISOString();
  const { data, error } = await sb.from("files").select("id, bucket, key").eq("note_id", noteId).lt("created_at", cutoff);
  if (error) throw error;
  const stale = ((data ?? []) as StoredFile[]).filter((f) => !referenced.has(f.id));
  await purgeFiles(sb, stale);
}

export async function deleteNote(sb: SupabaseClient, id: string): Promise<void> {
  const { data: files } = await sb.from("files").select("id, bucket, key").eq("note_id", id);
  await purgeFiles(sb, (files ?? []) as StoredFile[]);
  const { error } = await sb.from("notes").delete().eq("id", id);
  if (error) throw error;
}
