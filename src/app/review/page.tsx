import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { AcceptAll, ReviewBusyProvider, ReviewButtons } from "@/components/ReviewButtons";
import { listPending, type PendingLink } from "@/lib/ai/suggest";
import { requireOwner } from "@/lib/auth";
import { kindOfLevel, kindWord } from "@/lib/particles";

async function ReviewList() {
  const { supabase } = await requireOwner();
  const { links, pages } = await listPending(supabase);
  const bySource = new Map<string, PendingLink[]>();
  for (const l of links) bySource.set(l.sourceId, [...(bySource.get(l.sourceId) ?? []), l]);

  if (!links.length && !pages.length) {
    return (
      <p className="text-[var(--muted)]">
        Nothing waiting. Ask Claude to “go through my new notes in Gauge” and its suggestions will show up here and in your particles.
      </p>
    );
  }
  return (
    <ReviewBusyProvider>
    <div className="space-y-8">
      <AcceptAll links={links.filter((l) => l.stillThere).map((l) => l.id)} pages={pages.map((p) => p.id)} />
      {pages.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">New particles</h2>
          <ul className="divide-y rounded border">
            {pages.map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-4 p-3 text-sm" data-testid="page-suggestion">
                <span>
                  <span className="font-medium">{p.title}</span>{" "}
                  <span className="text-[var(--muted)]">
                    ({kindWord(kindOfLevel(p.level))}
                    {p.parentTitle ? ` in ${p.parentTitle}` : ""})
                  </span>
                  {p.rationale && <span className="block text-[var(--muted)]">{p.rationale}</span>}
                </span>
                <ReviewButtons kind="page" id={p.id} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {[...bySource.entries()].map(([sourceId, list]) => (
        <section key={sourceId} className="space-y-2">
          <h2 className="font-semibold">
            Interactions in <Link href={`/node/${sourceId}`} className="underline">{list[0].sourceTitle}</Link>
          </h2>
          <ul className="divide-y rounded border">
            {list.map((l) => (
              <li key={l.id} className="flex items-start justify-between gap-4 p-3 text-sm" data-testid="link-suggestion">
                <span>
                  “{l.phrase}” → <span className="font-medium">{l.targetTitle}</span>
                  {l.rationale && <span className="block text-[var(--muted)]">{l.rationale}</span>}
                  {!l.stillThere && <span className="block text-amber-500">These words are no longer in the particle.</span>}
                </span>
                <ReviewButtons kind="link" id={l.id} canAccept={l.stillThere} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
    </ReviewBusyProvider>
  );
}

export default function ReviewPage() {
  return (
    <AppShell>
      <main className="gauge-page mx-auto max-w-3xl space-y-6 px-12 py-8">
        <h1 className="text-2xl font-semibold">Review</h1>
        <Suspense fallback={<p className="text-[var(--muted)]">Loading…</p>}>
          <ReviewList />
        </Suspense>
      </main>
    </AppShell>
  );
}
