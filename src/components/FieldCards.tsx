"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { loadSamplesAction, removeSamplesAction } from "@/app/actions";
import type { FieldCard } from "@/lib/fields";
import { fieldColour } from "@/lib/theme";
import { CreateParticleBox } from "./CreateParticleBox";
import { ParticleGlyph } from "./ParticleGlyph";
import { TREE_CHANGED } from "./Sidebar";
import { useTheme } from "./use-theme";

const refreshTree = () => window.dispatchEvent(new Event(TREE_CHANGED));

export function NewFieldForm() {
  const router = useRouter();
  return (
    <section className="rounded-lg border border-[var(--border)] p-5">
      <h2 className="mb-3 font-serif text-lg">New field</h2>
      <CreateParticleBox
        inline
        parent={null}
        kinds={["field"]}
        fieldOptions
        onDone={(node) => {
          if (!node) return;
          refreshTree();
          router.refresh();
        }}
      />
    </section>
  );
}

/** The user's fields as cards: colour, name, description, and what each holds. */
export function FieldCards({ fields }: { fields: FieldCard[] }) {
  const theme = useTheme();
  if (!fields.length) return <p className="text-sm text-[var(--muted)]">No fields yet. Make one above, or load the samples below to look around.</p>;
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {fields.map((f, i) => {
        const colour = fieldColour(f.colour, i, theme);
        const { hadrons, quarks, leptons, neutrinos } = f.counts;
        return (
          <li key={f.id}>
            <Link
              href={`/node/${f.id}`}
              className="flex h-full flex-col gap-2 rounded-lg border border-[var(--border)] p-4 transition-transform hover:-translate-y-0.5 hover:border-[var(--muted)]"
              style={{ borderTopColor: colour, borderTopWidth: 3 }}
            >
              <span className="flex items-center gap-2">
                <ParticleGlyph kind="field" size={16} colour={colour} />
                <span className="font-serif text-lg">{f.title}</span>
                {f.hidden && <span className="ml-auto rounded bg-[var(--chip)] px-1.5 py-0.5 text-xs text-[var(--muted)]">Hidden from map</span>}
              </span>
              {f.description && <span className="line-clamp-2 text-sm text-[var(--muted)]">{f.description}</span>}
              <span className="mt-auto font-mono text-xs text-[var(--muted)]" title="Hadrons · Quarks · Leptons · Neutrinos">
                {hadrons} H · {quarks} Q · {leptons} L · {neutrinos} <span className="font-serif italic">ν</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Load or remove the showcase universe. */
export function SampleControls({ loaded, old = false, starter = false }: { loaded: boolean; old?: boolean; starter?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function go(action: typeof loadSamplesAction | typeof removeSamplesAction) {
    setBusy(true);
    setError(null);
    const res = await action();
    setBusy(false);
    setConfirming(false);
    if (!res.ok) return setError(res.error);
    refreshTree();
    router.refresh();
  }

  return (
    <section aria-label="Sample universe" className="rounded-lg border border-dashed border-[var(--border)] p-5 text-sm">
      <h2 className="mb-1 font-serif text-lg">{starter ? "Starter notebook" : "Sample universe"}</h2>
      <p className="mb-3 text-[var(--muted)]">
        {starter
          ? "A short tour of Gauge in plain words, then two everyday subjects to look around in. Your own particles are never touched."
          : "Four fields — Quantum Mechanics, Linear Algebra, Classical Mechanics and Group Theory — with hadrons, quarks, leptons, neutrinos and their interactions, to show how it all fits. Your own particles are never touched."}
      </p>
      {loaded && old && (
        <p role="note" className="mb-3 text-amber-500">
          The samples have changed: Remove samples, then Load samples to get the new ones.
        </p>
      )}
      {!loaded ? (
        <button disabled={busy} onClick={() => go(loadSamplesAction)} className="rounded bg-[var(--ink)] px-3 py-1.5 text-[var(--bg)] disabled:opacity-50">
          {busy ? "Loading…" : "Load samples"}
        </button>
      ) : confirming ? (
        <div role="alertdialog" aria-label="Remove samples?" className="flex flex-wrap items-center gap-2">
          <span>Remove every sample particle, with its notes?</span>
          <button disabled={busy} onClick={() => go(removeSamplesAction)} className="rounded bg-red-600 px-3 py-1.5 text-white disabled:opacity-50">
            Remove samples
          </button>
          <button onClick={() => setConfirming(false)} className="rounded px-3 py-1.5 text-[var(--muted)]">
            Keep them
          </button>
        </div>
      ) : (
        <button onClick={() => setConfirming(true)} className="rounded border border-[var(--border)] px-3 py-1.5">
          Remove samples
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-red-500">
          {error}
        </p>
      )}
    </section>
  );
}
