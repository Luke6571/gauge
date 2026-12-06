import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { TidyView } from "@/components/TidyView";
import { requireOwner } from "@/lib/auth";
import { tidyState } from "@/lib/tidy";

async function Tidy() {
  const { supabase } = await requireOwner();
  return <TidyView state={await tidyState(supabase)} />;
}

export default function TidyPage() {
  return (
    <AppShell>
      <main className="gauge-page mx-auto max-w-3xl space-y-6 px-12 py-14">
        <header className="space-y-2">
          <h1 className="font-serif text-3xl">Tidy up</h1>
          <p className="text-[var(--muted)]">Every interaction now comes from highlighted words in a note. These ones don’t yet.</p>
        </header>
        <Suspense fallback={<p className="text-sm text-[var(--muted)]">Looking…</p>}>
          <Tidy />
        </Suspense>
      </main>
    </AppShell>
  );
}
