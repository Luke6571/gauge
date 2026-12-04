import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteObject } from "@/lib/storage";
import type { StoredFile } from "@/lib/types";

type FileRef = Pick<StoredFile, "id" | "bucket" | "key">;

/** Remove stored objects first, then their rows — never leave invisible bytes behind. */
export async function purgeFiles(sb: SupabaseClient, files: FileRef[]): Promise<void> {
  for (const f of files) await deleteObject(f.bucket, f.key);
  if (files.length) {
    const { error } = await sb.from("files").delete().in("id", files.map((f) => f.id));
    if (error) throw error;
  }
}

/**
 * Files a page no longer needs: if another page still shows one (a copied block), hand it over to that page;
 * otherwise delete it.
 */
export async function releaseFiles(sb: SupabaseClient, files: FileRef[], fromNoteId: string | null): Promise<void> {
  const orphans: FileRef[] = [];
  for (const f of files) {
    const { data: other, error } = await sb.rpc("note_referencing_file", { file_id: f.id, exclude_note: fromNoteId });
    if (error) throw error;
    if (other) {
      const { error: moveErr } = await sb.from("files").update({ note_id: other }).eq("id", f.id);
      if (moveErr) throw moveErr;
    } else orphans.push(f);
  }
  await purgeFiles(sb, orphans);
}
