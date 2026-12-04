import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteObject } from "@/lib/storage";
import type { StoredFile } from "@/lib/types";

/** Remove stored objects first, then their rows — never leave invisible bytes behind. */
export async function purgeFiles(sb: SupabaseClient, files: Pick<StoredFile, "id" | "bucket" | "key">[]): Promise<void> {
  for (const f of files) await deleteObject(f.bucket, f.key);
  if (files.length) {
    const { error } = await sb.from("files").delete().in("id", files.map((f) => f.id));
    if (error) throw error;
  }
}
