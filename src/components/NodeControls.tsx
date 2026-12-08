"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition, type FormEvent } from "react";
import { createNodeAction, renameNodeAction } from "@/app/actions";
import { DeleteDialog } from "./DeleteDialog";
import { SymbolTex } from "./SymbolTex";
import { SYMBOL_CHANGED, TREE_CHANGED } from "./Sidebar";

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string; data?: unknown }>, after?: (data: unknown) => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong");
      else {
        after?.(res.data);
        window.dispatchEvent(new Event(TREE_CHANGED));
        router.refresh();
      }
    });
  return { pending, error, run };
}

export function AddNodeForm({ parentId, levelLabel }: { parentId: string | null; levelLabel: string }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const { pending, error, run } = useAction();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(
      () => createNodeAction(title, parentId),
      (node) => {
        setTitle("");
        router.push(`/node/${(node as { id: string }).id}`);
      },
    );
  };
  return (
    <form onSubmit={submit} className="flex gap-2">
      <input
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder={`New ${levelLabel}…`}
        aria-label={`New ${levelLabel}`}
        className="flex-1 rounded border px-2 py-1"
      />
      <button disabled={pending || !title.trim()} className="rounded bg-[var(--ink)] px-3 py-1 text-[var(--bg)] disabled:opacity-40">
        Add {levelLabel}
      </button>
      {error && <span role="alert" className="text-sm text-[var(--bad)]">{error}</span>}
    </form>
  );
}

/** Its symbol is set in its ⋯ menu, which says so here at once (a side peek isn't part of the page that reloads). */
export function NodeTitle({ id, title, symbol = null, small = false }: { id: string; title: string; symbol?: string | null; small?: boolean }) {
  const [value, setValue] = useState(title);
  const [changed, setChanged] = useState<string | null>(null);
  const { error, run } = useAction();
  useEffect(() => {
    const on = (e: Event) => {
      const d = (e as CustomEvent<{ id: string; tex: string }>).detail;
      if (d.id === id) setChanged(d.tex);
    };
    window.addEventListener(SYMBOL_CHANGED, on);
    return () => window.removeEventListener(SYMBOL_CHANGED, on);
  }, [id]);
  return (
    <div className="space-y-1">
      <div className="flex items-baseline gap-3">
        <div className={`gauge-title gauge-grow ${small ? "text-3xl font-semibold" : "gauge-title-big"}`} data-value={value}>
          <textarea
            aria-label="Title"
            rows={1}
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              e.currentTarget.blur();
            }}
            onBlur={() => value.trim() && value !== title && run(() => renameNodeAction(id, value))}
          />
        </div>
        <SymbolTex tex={changed ?? symbol ?? ""} className="shrink-0 text-2xl" />
      </div>
      {error && <p role="alert" className="text-sm text-[var(--bad)]">{error}</p>}
    </div>
  );
}

export function DeleteNodeButton({ id, parentId }: { id: string; parentId: string | null }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  return (
    <span>
      <button className="font-sans text-sm text-[var(--muted)] underline underline-offset-4 hover:text-[var(--bad)]" onClick={() => setAsking(true)}>
        Delete
      </button>
      {asking && (
        <DeleteDialog
          id={id}
          onCancel={() => setAsking(false)}
          onDeleted={() => {
            setAsking(false);
            router.push(parentId ? `/node/${parentId}` : "/");
            window.dispatchEvent(new Event(TREE_CHANGED));
            router.refresh();
          }}
        />
      )}
    </span>
  );
}
