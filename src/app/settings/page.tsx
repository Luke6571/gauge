import { Suspense } from "react";
import { ClaudeKey } from "@/components/ClaudeKey";
import { DecayToggle } from "@/components/DecayToggle";
import { PeopleList } from "@/components/PeopleList";
import { formatBytes, storageRows } from "@/components/storage-rows";
import { WideToggle } from "@/components/WideToggle";
import { keyMadeAt } from "@/lib/ai/keys";
import { requireMember } from "@/lib/auth";
import { listPeople } from "@/lib/people";
import { getUsage } from "@/lib/storage";
import { createAdminSupabase } from "@/lib/supabase/admin";

async function StorageMeter() {
  const { supabase } = await requireMember();
  const rows = storageRows(await getUsage(supabase));
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.label} data-testid={`usage-${r.label}`}>
          <div className="flex justify-between text-sm">
            <span className={r.label === "Total" ? "font-medium" : ""}>{r.label}</span>
            <span className="text-[var(--muted)]">
              {formatBytes(r.used)} / {formatBytes(r.cap)} ({r.percent}%)
            </span>
          </div>
          <div className="mt-1 h-2 rounded bg-[var(--chip)]">
            <div
              className={`h-2 rounded ${r.percent >= 90 ? "bg-red-500" : "bg-[var(--accent)]"}`}
              style={{ width: `${r.percent}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Only the admin sees who else uses Gauge. */
async function People() {
  const { user, isAdmin } = await requireMember();
  if (!isAdmin) return null;
  return (
    <section className="space-y-4">
      <h1 className="text-2xl font-semibold">People</h1>
      <PeopleList people={await listPeople(createAdminSupabase(), user.id)} />
    </section>
  );
}

async function Decay() {
  return <DecayToggle initial={(await requireMember()).decay} />;
}

async function Claude() {
  const { user } = await requireMember();
  return <ClaudeKey madeAt={await keyMadeAt(createAdminSupabase(), user.id)} />;
}

export default function SettingsPage() {
  return (
    <main className="mx-auto min-h-[calc(100vh-56px)] max-w-xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">Preferences</h1>
      <WideToggle />
      <Suspense fallback={null}>
        <Decay />
      </Suspense>
      <Suspense fallback={null}>
        <People />
      </Suspense>
      <h1 className="text-2xl font-semibold">Claude</h1>
      <Suspense fallback={<p className="text-[var(--muted)]">Loading…</p>}>
        <Claude />
      </Suspense>
      <h1 className="text-2xl font-semibold">Storage</h1>
      <p className="text-sm text-[var(--muted)]">Shared by everyone. Everything lives in the cloud. New files fill R2 first, then Backblaze B2.</p>
      <Suspense fallback={<p className="text-[var(--muted)]">Loading…</p>}>
        <StorageMeter />
      </Suspense>
    </main>
  );
}
