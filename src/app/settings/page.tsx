import { Suspense } from "react";
import { formatBytes, storageRows } from "@/components/storage-rows";
import { requireOwner } from "@/lib/auth";
import { getUsage } from "@/lib/storage";

async function StorageMeter() {
  const { supabase } = await requireOwner();
  const rows = storageRows(await getUsage(supabase));
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.label} data-testid={`usage-${r.label}`}>
          <div className="flex justify-between text-sm">
            <span className={r.label === "Total" ? "font-medium" : ""}>{r.label}</span>
            <span className="text-neutral-500">
              {formatBytes(r.used)} / {formatBytes(r.cap)} ({r.percent}%)
            </span>
          </div>
          <div className="mt-1 h-2 rounded bg-neutral-200">
            <div
              className={`h-2 rounded ${r.percent >= 90 ? "bg-red-500" : "bg-blue-500"}`}
              style={{ width: `${r.percent}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function SettingsPage() {
  return (
    <main className="light-surface mx-auto min-h-[calc(100vh-56px)] max-w-xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Storage</h1>
      <p className="text-sm text-neutral-500">Everything lives in the cloud. New files fill R2 first, then Backblaze B2.</p>
      <Suspense fallback={<p className="text-neutral-400">Loading…</p>}>
        <StorageMeter />
      </Suspense>
    </main>
  );
}
