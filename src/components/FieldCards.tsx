"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { loadSamplesAction, removeSamplesAction } from "@/app/actions";
import { CreateParticleBox } from "./CreateParticleBox";
import { TREE_CHANGED } from "./Sidebar";

const refreshTree = () => window.dispatchEvent(new Event(TREE_CHANGED));

export function NewFieldForm() {
  const router = useRouter();
  return (
    <section>
      <h2 className="mb-3 font-serif text-[26px]">New field</h2>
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
    <section aria-label="Sample universe" className="max-w-xl">
      <h2 className="mb-1 font-serif text-[26px]">{starter ? "Starter notebook" : "Sample universe"}</h2>
      <p className="mb-3 text-[var(--muted)]">
        {starter
          ? "A short tour of Gauge in plain words, then two everyday subjects to look around in. Your own particles are never touched."
          : "Four fields (Quantum Mechanics, Linear Algebra, Classical Mechanics and Group Theory) with hadrons, quarks, leptons, neutrinos and their interactions, to show how it all fits. Your own particles are never touched."}
      </p>
      {loaded && old && (
        <p role="note" className="mb-3 text-[var(--warn)]">
          The samples have changed: Remove samples, then Load samples to get the new ones.
        </p>
      )}
      {!loaded ? (
        <button disabled={busy} onClick={() => go(loadSamplesAction)} className="rounded-full bg-[var(--ink)] px-5 py-2 text-[var(--bg)] disabled:opacity-50">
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
        <button onClick={() => setConfirming(true)} className="rounded-full border border-[var(--ink)] px-5 py-2">
          Remove samples
        </button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-[var(--bad)]">
          {error}
        </p>
      )}
    </section>
  );
}
