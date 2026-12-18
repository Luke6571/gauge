"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { undoAction } from "@/app/actions";
import { movesPending } from "@/lib/pending-moves";
import type { UndoRecord } from "@/lib/undo";
import { TREE_CHANGED } from "./Sidebar";

const UNDO_PUSH = "gauge:undo-push";
const NOTE = "gauge:undo-note";
const KEEP = 20;

/** Remember a move so ⌘Z can take it back (and say so at the bottom of the screen). */
export function pushUndo(record: UndoRecord) {
  if (record.rows.length) window.dispatchEvent(new CustomEvent(UNDO_PUSH, { detail: record }));
}

/** Show a short note at the bottom of the screen (e.g. why a drop was refused). */
export function showNote(text: string) {
  window.dispatchEvent(new CustomEvent(NOTE, { detail: text }));
}

/** Typing somewhere: ⌘Z there belongs to that box or the note editor. */
function typing(el: Element | null): boolean {
  if (!el) return false;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  return !!(el as HTMLElement).closest?.('[contenteditable="true"]');
}

/** Keeps this tab's last moves; ⌘Z (Ctrl+Z) outside text boxes puts the latest back. */
export function UndoHost() {
  const router = useRouter();
  const stack = useRef<UndoRecord[]>([]);
  const busy = useRef(false);
  const [note, setNote] = useState<{ text: string; n: number } | null>(null);

  useEffect(() => {
    const say = (text: string) => setNote((p) => ({ text, n: (p?.n ?? 0) + 1 }));
    const onPush = (e: Event) => {
      const rec = (e as CustomEvent<UndoRecord>).detail;
      stack.current = [...stack.current, rec].slice(-KEEP);
      say(`${rec.label} · ⌘Z to undo`);
    };
    const onNote = (e: Event) => say((e as CustomEvent<string>).detail);
    const onKey = async (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      if (typing(document.activeElement)) return;
      if (busy.current || movesPending() > 0) {
        e.preventDefault();
        return say("Still saving…");
      }
      const rec = stack.current.pop();
      if (!rec) return;
      e.preventDefault();
      busy.current = true;
      try {
        const res = await undoAction(rec);
        say(res.ok ? "Undone" : res.error);
        window.dispatchEvent(new Event(TREE_CHANGED));
        router.refresh();
      } finally {
        busy.current = false;
      }
    };
    window.addEventListener(UNDO_PUSH, onPush);
    window.addEventListener(NOTE, onNote);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(UNDO_PUSH, onPush);
      window.removeEventListener(NOTE, onNote);
      window.removeEventListener("keydown", onKey);
    };
  }, [router]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 4000);
    return () => clearTimeout(t);
  }, [note]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 left-1/2 z-50 -translate-x-1/2">
      {note && (
        <p key={note.n} className="gauge-pop gauge-rise px-3 py-1.5 text-sm text-[var(--ink)]">
          {note.text}
        </p>
      )}
    </div>
  );
}
