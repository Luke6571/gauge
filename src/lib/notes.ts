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

export async function saveNote(sb: SupabaseClient, id: string, content: unknown[], plainText: string): Promise<void> {
  const { error } = await sb
    .from("notes")
    .update({ content, plain_text: plainText, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteNote(sb: SupabaseClient, id: string): Promise<void> {
  const { data: files } = await sb.from("files").select("id, bucket, key").eq("note_id", id);
  await purgeFiles(sb, (files ?? []) as StoredFile[]);
  const { error } = await sb.from("notes").delete().eq("id", id);
  if (error) throw error;
}
