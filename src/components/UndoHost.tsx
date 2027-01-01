"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { undoAction } from "@/app/actions";
import { movesPending } from "@/lib/pending-moves";
import type { UndoRecord } from "@/lib/undo";
import { TREE_CHANGED } from "./Sidebar";
import { typing } from "./typing";

const UNDO_PUSH = "gauge:undo-push";
const NOTE = "gauge:undo-note";
const UNDO = "gauge:undo";
const KEEP = 20;

/** Remember a move so ⌘Z can take it back (and say so at the bottom of the screen). */
export function pushUndo(record: UndoRecord) {
  if (record.rows.length) window.dispatchEvent(new CustomEvent(UNDO_PUSH, { detail: record }));
}

/** Show a short note at the bottom of the screen (e.g. why a drop was refused). */
export function showNote(text: string) {
  window.dispatchEvent(new CustomEvent(NOTE, { detail: text }));
}

/** Keeps this tab's last moves; ⌘Z (Ctrl+Z) outside text boxes, or Undo in the note about a move, puts the latest back. */
export function UndoHost() {
  const router = useRouter();
  const stack = useRef<UndoRecord[]>([]);
  const busy = useRef(false);
  const [note, setNote] = useState<{ text: string; n: number; undo: boolean } | null>(null);

  useEffect(() => {
    const say = (text: string, undo = false) => setNote((p) => ({ text, undo, n: (p?.n ?? 0) + 1 }));
    const onPush = (e: Event) => {
      const rec = (e as CustomEvent<UndoRecord>).detail;
      stack.current = [...stack.current, rec].slice(-KEEP);
      say(rec.label, true);
    };
    const onNote = (e: Event) => say((e as CustomEvent<string>).detail);
    const undo = async (e: Event) => {
      if (busy.current || movesPending() > 0) {
        e.preventDefault();
        return say("Still saving…", !busy.current && stack.current.length > 0);
      }
      const rec = stack.current.pop();
      if (!rec) return;
      e.preventDefault();
      busy.current = true;
      say("Undoing…");
      try {
        const res = await undoAction(rec).catch(() => null);
        if (!res) {
          stack.current.push(rec);
          return say("Couldn’t reach Gauge. Try again.", true);
        }
        say(res.ok ? "Undone" : res.error);
        window.dispatchEvent(new Event(TREE_CHANGED));
        router.refresh();
      } finally {
        busy.current = false;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      if (!typing(document.activeElement)) void undo(e);
    };
    window.addEventListener(UNDO, undo);
    window.addEventListener(UNDO_PUSH, onPush);
    window.addEventListener(NOTE, onNote);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(UNDO, undo);
      window.removeEventListener(UNDO_PUSH, onPush);
      window.removeEventListener(NOTE, onNote);
      window.removeEventListener("keydown", onKey);
    };
  }, [router]);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), note.undo ? 8000 : 4000);
    return () => clearTimeout(t);
  }, [note]);

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center">
      {note && (
        <p key={note.n} className={`gauge-pop gauge-rise flex min-w-0 items-center gap-3 py-1.5 text-sm text-[var(--ink)] ${note.undo ? "pointer-events-auto pl-4 pr-1.5" : "px-4"}`}>
          <span className="min-w-0 [overflow-wrap:anywhere]">{note.text}</span>
          {note.undo && (
            <button type="button" aria-keyshortcuts="Meta+Z Control+Z" onClick={() => window.dispatchEvent(new Event(UNDO))} className="flex min-h-9 shrink-0 items-center gap-2 rounded-[10px] px-2.5 font-semibold text-[var(--accent)] hover:bg-[var(--chip)] pointer-coarse:min-h-11">
              Undo
              <span aria-hidden="true" className="font-normal text-[var(--muted)] pointer-coarse:hidden">⌘Z</span>
            </button>
          )}
        </p>
      )}
    </div>
  );
}
