"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createParticleAction } from "@/app/actions";
import { KIND_LABEL, kindWord, type ParticleKind } from "@/lib/particles";
import { FIELD_COLOURS } from "@/lib/theme";
import type { GraphNode } from "@/lib/types";
import { popIn } from "./motion";
import { ParticleGlyph } from "./ParticleGlyph";
import { useHold } from "./use-hold";

export type CreateParent = { id: string; title: string; kind: ParticleKind };

/** The one place a particle is made: name, kind (among those allowed here) and, for a field, description and colour. */
export function CreateParticleBox({
  parent,
  kinds,
  defaultKind,
  at,
  fieldOptions,
  initialTitle = "",
  inline,
  onDone,
}: {
  parent: CreateParent | null;
  kinds: ParticleKind[];
  defaultKind?: ParticleKind;
  at?: { x: number; y: number };
  fieldOptions?: boolean;
  initialTitle?: string;
  /** Shown inside the page (a form), not as a pop-up. */
  inline?: boolean;
  onDone: (node: GraphNode | null) => void;
}) {
  const [kind, setKind] = useState<ParticleKind>(defaultKind && kinds.includes(defaultKind) ? defaultKind : kinds[0]);
  const [title, setTitle] = useState(initialTitle);
  const [description, setDescription] = useState("");
  const [colour, setColour] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useHold(box);
  useLayoutEffect(() => popIn(box.current), []);
  const nameRef = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (!inline) nameRef.current?.focus();
  }, [inline]);

  const label = parent ? `New ${kindWord(kind)} in ${parent.title}` : `New ${kindWord(kind)}`;
  const withFieldOptions = fieldOptions && kind === "field";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError("Give it a name");
    setBusy(true);
    setError(null);
    const res = await createParticleAction({
      title,
      parentId: parent?.id ?? null,
      kind,
      ...(withFieldOptions ? { description, colour } : {}),
      ...(at ? { x: at.x, y: at.y } : {}),
    });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    setTitle("");
    setDescription("");
    setColour(null);
    onDone(res.data);
  }

  const form = (
    <form
      aria-label={inline ? label : undefined}
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !inline) {
          e.stopPropagation();
          onDone(null);
        }
      }}
      className="flex flex-col gap-4"
    >
      {!inline && (
        <h2 id={`${id}-h`} className="font-serif">
          {label}
        </h2>
      )}
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-[var(--muted)]">Name</span>
        <input
          ref={nameRef}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          className="gauge-box"
        />
      </label>
      {kinds.length > 1 && (
        <div role="radiogroup" aria-label="Kind" className="flex flex-wrap gap-2">
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={k === kind}
              onClick={() => setKind(k)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm pointer-coarse:min-h-11 ${
                k === kind ? "border-[var(--accent)] bg-[var(--chip)]" : "border-[var(--border)] text-[var(--muted)]"
              }`}
            >
              <ParticleGlyph kind={k} size={12} />
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
      )}
      {withFieldOptions && (
        <>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-[var(--muted)]">Description (optional)</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={500}
              rows={2}
              className="gauge-box"
            />
          </label>
          <div role="radiogroup" aria-label="Colour" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              role="radio"
              aria-checked={colour === null}
              onClick={() => setColour(null)}
              className={`h-7 rounded-full border px-3 text-sm pointer-coarse:h-9 ${colour === null ? "border-[var(--accent)]" : "border-[var(--border)] text-[var(--muted)]"}`}
            >
              Auto
            </button>
            {FIELD_COLOURS.dark.map((c, i) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-label={`Colour ${i + 1}`}
                aria-checked={colour === c}
                onClick={() => setColour(c)}
                className={`swatch h-7 w-7 rounded-full ${colour === c ? "ring-2 ring-[var(--ink)] ring-offset-2 ring-offset-[var(--bg)]" : ""}`}
                style={{ "--swatch-dark": c, "--swatch-light": FIELD_COLOURS.light[i] } as React.CSSProperties}
              />
            ))}
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-[var(--bad)]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        {!inline && (
          <button type="button" onClick={() => onDone(null)} className="gauge-skip">
            Cancel
          </button>
        )}
        <button type="submit" disabled={busy} className="gauge-do disabled:opacity-50">
          Add {kindWord(kind)}
        </button>
      </div>
    </form>
  );

  if (inline) return form;
  // On the body, so it is above the page wherever it was opened from.
  return createPortal(
    <div ref={popIn} data-motion="fade" className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 pb-4 pt-4 md:pt-[18vh]" onMouseDown={(e) => e.target === e.currentTarget && onDone(null)}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={`${id}-h`} className="gauge-pop gauge-ask">
        {form}
      </div>
    </div>,
    document.body,
  );
}
