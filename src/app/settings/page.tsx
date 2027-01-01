import { Suspense, type ReactNode } from "react";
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
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-[var(--chip)]">
            <div
              className={`h-2 rounded ${r.percent >= 90 ? "bg-[var(--bad)]" : "bg-[var(--accent)]"}`}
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
    <Part name="People" about="Everyone sees only their own notes.">
      <PeopleList people={await listPeople(createAdminSupabase(), user.id)} />
    </Part>
  );
}

async function Decay() {
  return <DecayToggle initial={(await requireMember()).decay} />;
}

async function Claude() {
  const { user } = await requireMember();
  return <ClaudeKey madeAt={await keyMadeAt(createAdminSupabase(), user.id)} />;
}

/** One part of Settings: what it is on the left, its controls on the right. */
function Part({ name, about, children }: { name: string; about?: string; children: ReactNode }) {
  return (
    <section className="gauge-part">
      <div>
        <h2 className="font-serif text-2xl">{name}</h2>
        {about && <p className="mt-1 text-sm text-[var(--muted)]">{about}</p>}
      </div>
      <div className="min-w-0 space-y-5">{children}</div>
    </section>
  );
}

const Waiting = () => (
  <div className="gauge-bones" role="status" aria-label="Opening">
    <i style={{ marginTop: 6 }} /> <i style={{ width: "70%" }} />
  </div>
);

export default function SettingsPage() {
  return (
    <main className="mx-auto min-h-[calc(100vh-64px)] max-w-4xl px-5 pb-20 pt-6 md:px-8">
      <h1 className="font-serif text-[40px] tracking-[-0.01em]">Settings</h1>
      <Part name="Reading and writing">
        <WideToggle />
        <Suspense fallback={null}>
          <Decay />
        </Suspense>
      </Part>
      <Suspense fallback={null}>
        <People />
      </Suspense>
      <Part name="Claude">
        <Suspense fallback={<Waiting />}>
          <Claude />
        </Suspense>
      </Part>
      <Part name="Storage" about="Shared by everyone. New files fill R2 first, then Backblaze B2.">
        <Suspense fallback={<Waiting />}>
          <StorageMeter />
        </Suspense>
      </Part>
    </main>
  );
}
