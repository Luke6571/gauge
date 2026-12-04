export type Bucket = "supabase" | "r2" | "b2";

const MB = 1024 ** 2;
const GB = 1024 ** 3;

export const SMALL_IMAGE_MAX = 2 * MB;
export const BUCKET_CAP = 9.5 * GB;
export const SUPABASE_CAP = 1 * GB;
export const MAX_UPLOAD = 200 * MB;
export const ALLOWED_MIME = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/svg+xml",
] as const;

export class StorageFullError extends Error {
  constructor(usage: Record<Bucket, number>) {
    const gb = (b: number) => (b / GB).toFixed(2);
    super(`Storage full (R2 ${gb(usage.r2)} GB, B2 ${gb(usage.b2)} GB used of 9.5 GB each)`);
    this.name = "StorageFullError";
  }
}

export class UploadRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UploadRejectedError";
  }
}

export function validateUpload(file: { size: number; mime: string }): void {
  if (!(ALLOWED_MIME as readonly string[]).includes(file.mime)) {
    throw new UploadRejectedError(`Unsupported file type: ${file.mime || "unknown"}. Upload PDFs or images.`);
  }
  if (file.size <= 0) throw new UploadRejectedError("The file is empty.");
  if (file.size > MAX_UPLOAD) throw new UploadRejectedError("Files must be 200 MB or smaller.");
}

/** Small images → Supabase; everything else fills R2, then B2. */
export function chooseBucket(file: { size: number; mime: string }, usage: Record<Bucket, number>): Bucket {
  if (file.mime.startsWith("image/") && file.size <= SMALL_IMAGE_MAX && usage.supabase + file.size <= SUPABASE_CAP) {
    return "supabase";
  }
  if (usage.r2 + file.size <= BUCKET_CAP) return "r2";
  if (usage.b2 + file.size <= BUCKET_CAP) return "b2";
  throw new StorageFullError(usage);
}
