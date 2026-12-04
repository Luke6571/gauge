import type { SupabaseClient } from "@supabase/supabase-js";
import { purgeFiles } from "@/lib/files";
import type { Note, StoredFile } from "@/lib/types";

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
