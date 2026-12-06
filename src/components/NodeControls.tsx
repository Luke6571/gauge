"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { createNodeAction, renameNodeAction, updateNodeAction } from "@/app/actions";
import { DeleteDialog } from "./DeleteDialog";
import { SymbolTex } from "./SymbolTex";
import { TREE_CHANGED } from "./Sidebar";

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
      <button disabled={pending || !title.trim()} className="rounded bg-black px-3 py-1 text-white disabled:opacity-40">
        Add {levelLabel}
      </button>
      {error && <span role="alert" className="text-sm text-red-600">{error}</span>}
    </form>
  );
}

export function NodeTitle({ id, title, symbol = null }: { id: string; title: string; symbol?: string | null }) {
  const [value, setValue] = useState(title);
  const [tex, setTex] = useState(symbol ?? "");
  const [shown, setShown] = useState(symbol ?? "");
  const { error, run } = useAction();
  const saveSymbol = () => tex.trim() !== shown && run(() => updateNodeAction(id, { symbol: tex }), () => setShown(tex.trim()));
  return (
    <div className="space-y-1">
      <div className="flex items-baseline gap-3">
        <input
          aria-label="Title"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => value.trim() && value !== title && run(() => renameNodeAction(id, value))}
          className="gauge-title min-w-0 flex-1 bg-transparent text-3xl font-semibold outline-none"
        />
        <SymbolTex tex={shown} className="shrink-0 text-2xl" />
      </div>
      <label className="flex items-center gap-2 text-xs text-[var(--muted)]">
        Symbol
        <input
          aria-label="Symbol"
          value={tex}
          maxLength={16}
          placeholder="e.g. \hbar"
          onChange={(e) => setTex(e.target.value)}
          onBlur={saveSymbol}
          className="w-36 rounded border border-[var(--border)] bg-transparent px-1.5 py-0.5 font-mono"
        />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function DeleteNodeButton({ id, parentId }: { id: string; parentId: string | null }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  return (
    <span>
      <button className="text-sm text-red-600 underline" onClick={() => setAsking(true)}>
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
