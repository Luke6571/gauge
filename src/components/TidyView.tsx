"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteHandMadeAction, tidyTextAction, turnIntoWordsAction } from "@/app/actions";
import type { Tidy } from "@/lib/tidy";
import { TREE_CHANGED } from "./Sidebar";

/** Lists what doesn't follow "every interaction comes from words" yet, and fixes it on request. */
export function TidyView({ state }: { state: Tidy }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const wordable = state.handMade.filter((h) => !h.fieldSource);
  const fieldOnly = state.handMade.filter((h) => h.fieldSource);
  const nothing = !state.handMade.length && !state.fieldWords.length && !state.wordlessNeutrinos;

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error ?? "Something went wrong");
      setConfirming(false);
      window.dispatchEvent(new Event(TREE_CHANGED));
      router.refresh();
    });

  if (nothing)
    return (
      <p role="status" className="text-[var(--muted)]">
        All tidy: every interaction comes from words. <Link href="/" className="underline">Back home</Link>
      </p>
    );

  return (
    <div className="space-y-8">
      {state.handMade.length > 0 && (
        <section aria-label="Interactions without words" className="space-y-3">
          <h2 className="font-serif text-lg">Interactions without words ({state.handMade.length})</h2>
          <ul className="divide-y divide-[var(--border)] rounded border border-[var(--border)] text-sm">
            {state.handMade.map((h) => (
              <li key={h.id} className="flex items-center gap-2 px-3 py-2">
                <Link href={`/node/${h.source.id}`} className="hover:underline">{h.source.title}</Link>
                <span className="text-[var(--muted)]">→</span>
                <Link href={`/node/${h.target.id}`} className="hover:underline">{h.target.title}</Link>
                <span className="ml-auto flex gap-1.5">
                  {!h.fieldSource && (
                    <button disabled={pending} aria-label={`Turn ${h.source.title} → ${h.target.title} into words`} onClick={() => act(() => turnIntoWordsAction([h.id]))} className="rounded border border-[var(--border)] px-2 py-0.5 text-xs hover:bg-[var(--chip)]">
                      Into words
                    </button>
                  )}
                  <button disabled={pending} aria-label={`Delete ${h.source.title} → ${h.target.title}`} onClick={() => act(() => deleteHandMadeAction([h.id]))} className="rounded px-2 py-0.5 text-xs text-[var(--bad)] hover:bg-red-500/10">
                    Delete
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-[var(--muted)]">
            Turn into words adds “See also: …” with the other particle’s name highlighted at the end of each note, so you can move it where it belongs.
          </p>
          <div className="flex flex-wrap gap-2">
            {wordable.length > 0 && (
              <button disabled={pending} onClick={() => act(() => turnIntoWordsAction(wordable.map((h) => h.id)))} className="rounded bg-[var(--ink)] px-3 py-1.5 text-sm text-[var(--bg)] disabled:opacity-50">
                Turn into words{fieldOnly.length ? ` (${wordable.length})` : ""}
              </button>
            )}
            {confirming ? (
              <span role="alertdialog" aria-label="Delete these interactions?" className="flex items-center gap-2 text-sm">
                Delete {state.handMade.length} for good?
                <button disabled={pending} onClick={() => act(() => deleteHandMadeAction(state.handMade.map((h) => h.id)))} className="rounded bg-red-600 px-3 py-1.5 text-white">
                  Delete
                </button>
                <button onClick={() => setConfirming(false)} className="px-2 text-[var(--muted)]">Keep</button>
              </span>
            ) : (
              <button disabled={pending} onClick={() => setConfirming(true)} className="rounded border border-red-500/60 px-3 py-1.5 text-sm text-[var(--bad)]">
                Delete all
              </button>
            )}
          </div>
        </section>
      )}

      {(state.fieldWords.length > 0 || state.wordlessNeutrinos > 0) && (
        <section aria-label="Text" className="space-y-3">
          <h2 className="font-serif text-lg">In the text</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {state.fieldWords.length > 0 && (
              <li>
                {state.fieldWords.length} {state.fieldWords.length === 1 ? "place points" : "places point"} at a field (
                {state.fieldWords.map((f) => `${f.sourceTitle} → ${f.fieldTitle}`).join(", ")}); the words stay as plain text.
              </li>
            )}
            {state.wordlessNeutrinos > 0 && (
              <li>
                {state.wordlessNeutrinos} {state.wordlessNeutrinos === 1 ? "neutrino has" : "neutrinos have"} no words yet; each gets a line with its name at the end of its parent’s note.
              </li>
            )}
          </ul>
          <button disabled={pending} onClick={() => act(tidyTextAction)} className="rounded bg-[var(--ink)] px-3 py-1.5 text-sm text-[var(--bg)] disabled:opacity-50">
            Tidy the text
          </button>
        </section>
      )}
      {error && <p role="alert" className="text-sm text-[var(--bad)]">{error}</p>}
    </div>
  );
}
