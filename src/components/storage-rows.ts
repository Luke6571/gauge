import { BUCKET_CAP, SUPABASE_CAP, type Bucket } from "@/lib/storage/choose-bucket";

export interface StorageRow {
  label: string;
  used: number;
  cap: number;
  percent: number;
}

const row = (label: string, used: number, cap: number): StorageRow => ({
  label,
  used,
  cap,
  percent: Math.min(100, Math.round((used / cap) * 100)),
});

export function storageRows(usage: Record<Bucket, number>): StorageRow[] {
  return [
    row("Cloudflare R2", usage.r2, BUCKET_CAP),
    row("Backblaze B2", usage.b2, BUCKET_CAP),
    row("Supabase (small images)", usage.supabase, SUPABASE_CAP),
    row("Total", usage.r2 + usage.b2 + usage.supabase, BUCKET_CAP * 2 + SUPABASE_CAP),
  ];
}

export function formatBytes(n: number): string {
  if (n === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
  const v = n / 1024 ** i;
  return `${Number(v.toFixed(2))} ${units[i]}`;
}
