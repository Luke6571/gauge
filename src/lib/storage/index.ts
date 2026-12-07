import "server-only";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { Bucket } from "./choose-bucket";
import { b2Client, r2Client } from "./s3";

export * from "./choose-bucket";
export { makeObjectKey } from "./keys";

export const SUPABASE_BUCKET = "notes-media";
const s3For = (bucket: "r2" | "b2") => (bucket === "r2" ? r2Client() : b2Client());

/** Bytes used per bucket by everyone together: the storage is shared. */
export async function getUsage(sb: SupabaseClient): Promise<Record<Bucket, number>> {
  const { data, error } = await sb.rpc("storage_totals");
  if (error) throw error;
  const usage: Record<Bucket, number> = { supabase: 0, r2: 0, b2: 0 };
  for (const row of (data ?? []) as { bucket: Bucket; bytes: number }[]) usage[row.bucket] = Number(row.bytes);
  return usage;
}

export async function presignUpload(
  bucket: Bucket,
  key: string,
  mime: string,
  size: number,
): Promise<{ url: string; headers: Record<string, string> }> {
  if (bucket === "supabase") {
    const { data, error } = await createAdminSupabase().storage.from(SUPABASE_BUCKET).createSignedUploadUrl(key);
    if (error) throw error;
    return { url: data.signedUrl, headers: { "Content-Type": mime } };
  }
  const { client, bucket: name } = s3For(bucket);
  const url = await getSignedUrl(client, new PutObjectCommand({ Bucket: name, Key: key, ContentType: mime, ContentLength: size }), {
    expiresIn: 3600,
  });
  return { url, headers: { "Content-Type": mime } };
}

export async function presignDownload(bucket: Bucket, key: string): Promise<string> {
  if (bucket === "supabase") {
    const { data, error } = await createAdminSupabase().storage.from(SUPABASE_BUCKET).createSignedUrl(key, 3600);
    if (error) throw error;
    return data.signedUrl;
  }
  const { client, bucket: name } = s3For(bucket);
  return getSignedUrl(client, new GetObjectCommand({ Bucket: name, Key: key }), { expiresIn: 3600 });
}

/** Size of a stored object, or null if it does not exist. */
export async function headObject(bucket: Bucket, key: string): Promise<{ size: number } | null> {
  if (bucket === "supabase") {
    const [dir, file] = key.split("/");
    const { data } = await createAdminSupabase().storage.from(SUPABASE_BUCKET).list(dir, { search: file });
    const hit = data?.find((o) => o.name === file);
    return hit ? { size: Number(hit.metadata?.size ?? 0) } : null;
  }
  const { client, bucket: name } = s3For(bucket);
  try {
    const res = await client.send(new HeadObjectCommand({ Bucket: name, Key: key }));
    return { size: Number(res.ContentLength ?? 0) };
  } catch {
    return null;
  }
}

export async function deleteObject(bucket: Bucket, key: string): Promise<void> {
  if (bucket === "supabase") {
    const { error } = await createAdminSupabase().storage.from(SUPABASE_BUCKET).remove([key]);
    if (error) throw error;
    return;
  }
  const { client, bucket: name } = s3For(bucket);
  await client.send(new DeleteObjectCommand({ Bucket: name, Key: key }));
}
