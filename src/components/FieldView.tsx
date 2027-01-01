"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteLegacyFieldNoteAction, updateNodeAction } from "@/app/actions";
import type { ConnectedField, FieldContents, LegacyFieldNote } from "@/lib/fields";
import type { ParticleKind } from "@/lib/particles";
import { fieldColour, readFont } from "@/lib/theme";
import type { GraphNode } from "@/lib/types";
import { CreateParticleBox } from "./CreateParticleBox";
import { FieldOutline } from "./FieldOutline";
import { NodeTitle } from "./NodeControls";
import { ParticleGlyph } from "./ParticleGlyph";
import { TREE_CHANGED } from "./Sidebar";
import { useTheme } from "./use-theme";

const MAX = 500;
const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** A field is a folder: a name, a short description, and an outline of everything it holds. Nothing else is written here. */
export function FieldView({
  field,
  colourIndex,
  contents,
  legacy,
  connected,
  fieldOrder,
}: {
  field: Pick<GraphNode, "id" | "title" | "parent_id" | "description" | "colour" | "font" | "symbol">;
  connected: ConnectedField[];
  fieldOrder: string[];
  colourIndex: number;
  contents: FieldContents;
  legacy: LegacyFieldNote | null;
}) {
  const router = useRouter();
  const theme = useTheme();
  // Colour, font and the map are set in the sidebar's ⋯ menu.
  const font = readFont(field.font);
  const colour = fieldColour(field.colour, colourIndex, theme);
  const [description, setDescription] = useState(field.description ?? "");
  const [saved, setSaved] = useState(field.description ?? "");
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState<ParticleKind | null>(null);
  const [confirming, setConfirming] = useState(false);
  const { counts } = contents;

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
    <div data-font={font} className="space-y-6">
      <nav className="gauge-crumbs" aria-label="Breadcrumb">
        <Link href="/">Your universe</Link>
      </nav>
      <NodeTitle key={`title-${field.id}`} id={field.id} title={field.title} symbol={field.symbol ?? null} />

      <label className="group relative block">
        <span className="sr-only">Description</span>
        <textarea
          aria-label="Description"
          value={description}
          maxLength={MAX}
          rows={1}
          placeholder="What this field covers (optional)"
          onChange={(e) => setDescription(e.target.value)}
          onBlur={saveDescription}
          className="block w-full max-w-[44rem] resize-none border-0 bg-transparent font-serif text-[21px] leading-relaxed outline-none [field-sizing:content] placeholder:text-[var(--muted)]"
        />
        <span className="absolute right-0 top-full text-[13px] tabular-nums text-[var(--muted)] opacity-0 transition-opacity group-focus-within:opacity-100">
          {description.length}/{MAX}
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <p aria-label="Overview" className="mr-auto text-[var(--muted)]">
          {count(counts.hadrons, "hadron")}, {count(counts.quarks, "quark")}, {count(counts.leptons, "lepton")}, {count(counts.neutrinos, "neutrino")}
        </p>
        <div className="flex flex-wrap gap-2 text-[15px]">
          <button onClick={() => setCreating("hadron")} className="gauge-pill">
            + Hadron
          </button>
          <button onClick={() => setCreating("lepton")} className="gauge-pill">
            + Lepton
          </button>
          <Link href={`/map?focus=${field.id}`} className="gauge-pill">
            Show on map
          </Link>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[var(--bad)]">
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

      <FieldOutline items={contents.outline} colour={colour} />

      {connected.length > 0 && (
        <section aria-label="Most connected" className="pt-6">
          <h2 className="font-serif text-2xl">Most connected</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            {connected.map((c) => {
              const col = fieldColour(c.colour, Math.max(0, fieldOrder.indexOf(c.id)), theme);
              return (
                <li key={c.id}>
                  <Link href={`/node/${c.id}`} className="gauge-pill" style={{ "--row": col } as React.CSSProperties}>
                    <ParticleGlyph kind="field" colour={col} />
                    {c.title}
                    <span className="text-[var(--muted)]">{count(c.count, "interaction")}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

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
