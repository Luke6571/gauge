import { validateUpload } from "@/lib/storage/choose-bucket";
import type { StoredFile } from "@/lib/types";

type Put = (url: string, headers: Record<string, string>, body: Blob, onProgress?: (fraction: number) => void) => Promise<void>;

/** PUT with upload progress (fetch has no upload progress events). */
const xhrPut: Put = (url, headers, body, onProgress) =>
  new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    Object.entries(headers).forEach(([k, v]) => xhr.setRequestHeader(k, v));
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve() : reject(new Error(`Upload failed (${xhr.status})`)));
    xhr.onerror = () => reject(new Error("Upload failed: network error"));
    xhr.send(body);
  });

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `Request failed (${res.status})`);
  return json as T;
}

/** Browser → presign → direct PUT to the chosen bucket → record. The file never passes through our server. */
export async function uploadFile(
  file: File,
  opts: { nodeId?: string; noteId?: string; onProgress?: (fraction: number) => void; put?: Put } = {},
): Promise<StoredFile> {
  const mime = file.type;
  validateUpload({ size: file.size, mime });
  const pre = await postJson<{ uploadUrl: string; headers: Record<string, string>; pendingKey: string; bucket: StoredFile["bucket"] }>(
    "/api/files/presign",
    { name: file.name, size: file.size, mime },
  );
  await (opts.put ?? xhrPut)(pre.uploadUrl, pre.headers, file, opts.onProgress);
  const done = await postJson<{ file: StoredFile }>("/api/files/complete", {
    pendingKey: pre.pendingKey,
    bucket: pre.bucket,
    size: file.size,
    mime,
    name: file.name,
    ...(opts.nodeId ? { nodeId: opts.nodeId } : {}),
    ...(opts.noteId ? { noteId: opts.noteId } : {}),
  });
  return done.file;
}
