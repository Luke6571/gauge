import { Suspense } from "react";
import { FieldCards, NewFieldForm, SampleControls } from "@/components/FieldCards";
import { requireMember } from "@/lib/auth";
import { universe } from "@/lib/fields";
import { hasOldSamples, hasSamples, replaceOldSamples } from "@/lib/samples";
import { listDecaying } from "@/lib/halflife";
import { tidyState } from "@/lib/tidy";
import Link from "next/link";
import { DecayingList } from "@/components/DecayingList";

async function Universe() {
  const { supabase, isAdmin, decay } = await requireMember();
  if (isAdmin) await replaceOldSamples(supabase); // only they had Gauge when there were old ones
  const [fields, samples, oldSamples, decaying, tidy] = await Promise.all([universe(supabase), hasSamples(supabase), hasOldSamples(supabase), decay ? listDecaying(supabase) : [], tidyState(supabase)]);
  const untidy = tidy.handMade.length + tidy.fieldWords.length + tidy.wordlessNeutrinos;
  return (
    <>
      {untidy > 0 && (
        <p role="note" className="rounded border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
          Some interactions have no words yet. <Link href="/tidy" className="font-medium underline">Tidy up</Link>
        </p>
      )}
      <FieldCards fields={fields} />
      {decay && <DecayingList items={decaying} fieldOrder={fields.map((f) => f.id)} />}
      <SampleControls loaded={samples} old={oldSamples} starter={!isAdmin} />
    </>
  );
}

export default function Home() {
  return (
    <>
      <main className="gauge-page mx-auto max-w-3xl space-y-8 px-4 md:px-12 py-14">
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
    </>
  );
}
