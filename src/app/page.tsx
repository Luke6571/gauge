import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { FieldCards, NewFieldForm, SampleControls } from "@/components/FieldCards";
import { requireOwner } from "@/lib/auth";
import { universe } from "@/lib/fields";
import { hasSamples } from "@/lib/samples";
import { listDecaying } from "@/lib/halflife";
import { DecayingList } from "@/components/DecayingList";

async function Universe() {
  const { supabase } = await requireOwner();
  const [fields, samples, decaying] = await Promise.all([universe(supabase), hasSamples(supabase), listDecaying(supabase)]);
  return (
    <>
      <FieldCards fields={fields} />
      <DecayingList items={decaying} fieldOrder={fields.map((f) => f.id)} />
      <SampleControls loaded={samples} />
    </>
  );
}

export default function Home() {
  return (
    <AppShell>
      <main className="mx-auto max-w-3xl space-y-8 px-12 py-14">
        <header className="space-y-2">
          <h1 className="font-serif text-3xl">Your universe</h1>
          <p className="text-[var(--muted)]">
            Fields hold hadrons and leptons; hadrons bind quarks; neutrinos come out of quarks and leptons. Press ⌘K anywhere to find or
            create a particle.
          </p>
        </header>
        <NewFieldForm />
        <Suspense fallback={<p className="text-sm text-[var(--muted)]">Loading your fields…</p>}>
          <Universe />
        </Suspense>
      </main>
    </AppShell>
  );
}
