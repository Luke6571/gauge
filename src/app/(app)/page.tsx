import { Suspense } from "react";
import { NewFieldForm, SampleControls } from "@/components/FieldCards";
import { requireMember } from "@/lib/auth";
import { universe } from "@/lib/fields";
import { hasOldSamples, hasSamples, replaceOldSamples } from "@/lib/samples";
import { listDecaying } from "@/lib/halflife";
import { tidyState } from "@/lib/tidy";
import { Universe } from "@/components/home/Universe";
import Link from "next/link";
import { PickUp } from "@/components/PickUp";
import { DecayingList } from "@/components/DecayingList";

async function UniverseScreen() {
  const { supabase, isAdmin, decay } = await requireMember();
  if (isAdmin) await replaceOldSamples(supabase); // only they had Gauge when there were old ones
  const [fields, samples, oldSamples, decaying, tidy] = await Promise.all([universe(supabase, decay ? new Date() : null), hasSamples(supabase), hasOldSamples(supabase), decay ? listDecaying(supabase) : [], tidyState(supabase)]);
  const untidy = tidy.handMade.length + tidy.fieldWords.length + tidy.wordlessNeutrinos;
  return (
    <>
      <Universe fields={fields}>
        <Heading />
        <PickUp />
        {!fields.length && <p className="mt-3 max-w-md text-lg">No fields yet. Make one below, or load the samples to look around.</p>}
        {untidy > 0 && (
          <p role="note" className="mt-1">
            Some interactions have no words yet. <Link href="/tidy" className="underline underline-offset-4">Tidy up</Link>
          </p>
        )}
      </Universe>
      <div className="grid gap-x-16 gap-y-12 px-5 py-14 md:px-6 xl:grid-cols-2">
        <NewFieldForm />
        <SampleControls loaded={samples} old={oldSamples} starter={!isAdmin} />
        {decay && <DecayingList items={decaying} fieldOrder={fields.map((f) => f.id)} />}
      </div>
    </>
  );
}

const Heading = () => <h1 className="font-serif text-[32px] leading-tight tracking-[-0.01em] md:text-[40px]">Your universe</h1>;

export default function Home() {
  return (
    <main>
      <Suspense
        fallback={
          <div className="h-[calc(100vh-64px)] px-5 pt-2 md:px-6">
            <Heading />
          </div>
        }
      >
        <UniverseScreen />
      </Suspense>
    </main>
  );
}
