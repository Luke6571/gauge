"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteLegacyFieldNoteAction, updateNodeAction } from "@/app/actions";
import type { FieldContents, LegacyFieldNote } from "@/lib/fields";
import type { Interaction } from "@/lib/interactions";
import type { ParticleKind } from "@/lib/particles";
import { fieldColour } from "@/lib/theme";
import type { GraphNode } from "@/lib/types";
import { CreateParticleBox } from "./CreateParticleBox";
import { Interactions } from "./Interactions";
import { DeleteNodeButton, NodeTitle } from "./NodeControls";
import { ParticleGlyph } from "./ParticleGlyph";
import { TREE_CHANGED } from "./Sidebar";
import { useSurfaceTheme } from "./use-theme";

const MAX = 500;

/** A field is a folder: a name, a short description, and the hadrons and leptons it holds. Nothing else is written here. */
export function FieldView({
  field,
  colourIndex,
  contents,
  legacy,
  interactions,
}: {
  field: Pick<GraphNode, "id" | "title" | "parent_id" | "description" | "colour" | "symbol">;
  colourIndex: number;
  contents: FieldContents;
  legacy: LegacyFieldNote | null;
  interactions: Interaction[];
}) {
  const router = useRouter();
  const colour = fieldColour(field.colour, colourIndex, useSurfaceTheme());
  const [description, setDescription] = useState(field.description ?? "");
  const [saved, setSaved] = useState(field.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<ParticleKind | null>(null);
  const [confirming, setConfirming] = useState(false);
  const { counts } = contents;
  const total = counts.hadrons + counts.quarks + counts.leptons + counts.neutrinos;

  async function saveDescription() {
    if (description === saved) return;
    const res = await updateNodeAction(field.id, { description });
    if (!res.ok) return setError(res.error);
    setError(null);
    setSaved(description);
  }

  async function deleteLegacy() {
    const res = await deleteLegacyFieldNoteAction(field.id);
    setConfirming(false);
    if (!res.ok) return setError(res.error);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 font-mono text-xs uppercase tracking-wide text-[var(--muted)]">
        <ParticleGlyph kind="field" size={16} colour={colour} />
        <span>
          Field · {total} {total === 1 ? "particle" : "particles"}
        </span>
        <DeleteNodeButton id={field.id} parentId={field.parent_id} />
      </div>
      <NodeTitle key={field.id} id={field.id} title={field.title} symbol={field.symbol ?? null} />

      <label className="block space-y-1">
        <span className="sr-only">Description</span>
        <textarea
          aria-label="Description"
          value={description}
          maxLength={MAX}
          rows={3}
          placeholder="What this field covers (optional)"
          onChange={(e) => setDescription(e.target.value)}
          onBlur={saveDescription}
          className="w-full resize-y rounded border border-[var(--border)] bg-transparent px-3 py-2 text-[15px] leading-relaxed"
        />
        <span className="block text-right font-mono text-xs text-[var(--muted)]">
          {description.length}/{MAX}
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-500">
          {error}
        </p>
      )}

      {legacy && (
        <section role="note" className="rounded border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
          <p>
            This field still has old notes ({legacy.blocks} {legacy.blocks === 1 ? "block" : "blocks"}
            {legacy.files.length ? `, files: ${legacy.files.map((f) => f.name).join(", ")}` : ""}). Fields only hold particles now.
          </p>
          {confirming ? (
            <div role="alertdialog" aria-label="Delete old notes?" className="mt-2 space-y-2">
              <p>
                Delete these notes{legacy.files.length ? ` and ${legacy.files.length} ${legacy.files.length === 1 ? "file" : "files"}` : ""} for good? This can’t be
                undone.
              </p>
              <div className="flex gap-2">
                <button onClick={deleteLegacy} className="rounded bg-red-600 px-3 py-1 text-white">
                  Delete for good
                </button>
                <button onClick={() => setConfirming(false)} className="rounded px-3 py-1 text-[var(--muted)]">
                  Keep for now
                </button>
              </div>
            </div>
          ) : (
            <button onClick={() => setConfirming(true)} className="mt-2 rounded border border-[var(--border)] px-3 py-1">
              Delete old notes
            </button>
          )}
        </section>
      )}

      <section aria-label="Hadrons" className="space-y-2">
        <h2 className="flex items-center justify-between font-serif text-lg">
          Hadrons
          <button onClick={() => setCreating("hadron")} className="font-sans text-sm text-[var(--muted)] hover:text-[var(--ink)]">
            + Hadron
          </button>
        </h2>
        {contents.hadrons.length ? (
          <ul className="divide-y divide-[var(--border)] rounded border border-[var(--border)]">
            {contents.hadrons.map((h) => (
              <li key={h.id}>
                <Link href={`/node/${h.id}`} className="flex items-center gap-2 px-3 py-2 hover:bg-[var(--chip)]">
                  <ParticleGlyph kind="hadron" colour={colour} />
                  <span className="flex-1">{h.title}</span>
                  <span className="font-mono text-xs text-[var(--muted)]">
                    {h.quarks} {h.quarks === 1 ? "quark" : "quarks"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--muted)]">No hadrons yet. A hadron binds related quarks together.</p>
        )}
      </section>

      <section aria-label="Leptons" className="space-y-2">
        <h2 className="flex items-center justify-between font-serif text-lg">
          Leptons
          <button onClick={() => setCreating("lepton")} className="font-sans text-sm text-[var(--muted)] hover:text-[var(--ink)]">
            + Lepton
          </button>
        </h2>
        {contents.leptons.length ? (
          <ul className="divide-y divide-[var(--border)] rounded border border-[var(--border)]">
            {contents.leptons.map((l) => (
              <li key={l.id}>
                <Link href={`/node/${l.id}`} className="flex items-center gap-2 px-3 py-2 hover:bg-[var(--chip)]">
                  <ParticleGlyph kind="lepton" colour={colour} />
                  <span className="flex-1">{l.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-[var(--muted)]">No leptons yet. A lepton is an idea that stands on its own in this field.</p>
        )}
      </section>

      <Interactions key={field.id} nodeId={field.id} initial={interactions} />

      <Link href={`/map?focus=${field.id}`} className="inline-block text-sm text-[var(--muted)] underline-offset-4 hover:underline">
        Show on map →
      </Link>

      {creating && (
        <CreateParticleBox
          parent={{ id: field.id, title: field.title, kind: "field" }}
          kinds={["hadron", "lepton"]}
          defaultKind={creating}
          onDone={(node) => {
            setCreating(null);
            if (!node) return;
            window.dispatchEvent(new Event(TREE_CHANGED));
            router.refresh();
          }}
        />
      )}
    </div>
  );
}
