"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { popIn } from "./motion";
import { useHold } from "./use-hold";
import { deleteNodeAction, insideAction } from "@/app/actions";

const SHOWN = 6;

/** Asks before deleting a particle, naming everything inside that would go with it. */
export function DeleteDialog({ id, onDeleted, onCancel }: { id: string; onDeleted: () => void; onCancel: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useHold(box);
  useLayoutEffect(() => popIn(box.current), []);
  const [found, setFound] = useState<{ title: string; inside: { id: string; title: string }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    insideAction(id).then((res) => {
      if (cancelled) return;
      if (res.ok) setFound(res.data);
      else setError(res.error);
    });
    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel, busy]);

  async function confirm() {
    if (!found) return;
    setBusy(true);
    setError(null);
    const res = await deleteNodeAction(id, found.inside.map((n) => n.id));
    if (res.ok) return onDeleted();
    setBusy(false);
    setError(res.error);
    // What's inside may have changed: show it as it is now before asking again.
    const again = await insideAction(id);
    if (again.ok) setFound(again.data);
  }

  const n = found?.inside.length ?? 0;
  return createPortal(
    <div ref={popIn} data-motion="fade" className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4" onMouseDown={() => !busy && onCancel()}>
      <div ref={box} role="alertdialog" aria-modal="true" aria-label="Are you sure?" className="gauge-pop gauge-ask max-w-full space-y-3" onMouseDown={(e) => e.stopPropagation()}>
        <h2 className="font-serif text-lg">Are you sure?</h2>
        {found ? (
          <>
            <p className="break-words">
              {n > 0
                ? `This deletes ${found.title} and the ${n === 1 ? "particle" : `${n} particles`} inside it, with all their notes and files.`
                : `This deletes ${found.title}, its notes and attached files.`}{" "}
              It can’t be undone.
            </p>
            {n > 0 && (
              <ul className="list-disc space-y-0.5 break-words pl-5 text-[var(--muted)]">
                {found.inside.slice(0, SHOWN).map((c) => (
                  <li key={c.id}>{c.title}</li>
                ))}
                {n > SHOWN && <li>and {n - SHOWN} more</li>}
              </ul>
            )}
          </>
        ) : (
          !error && <p className="text-[var(--muted)]">Checking what’s inside…</p>
        )}
        {error && <p role="alert" className="text-[var(--bad)]">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" autoFocus disabled={busy} onClick={onCancel} className="gauge-skip">
            Cancel
          </button>
          <button type="button" disabled={!found || busy} onClick={() => void confirm()} className="gauge-do gauge-danger disabled:opacity-40">
            {busy ? "Deleting…" : n > 0 ? `Delete all ${n + 1}` : "Delete"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
