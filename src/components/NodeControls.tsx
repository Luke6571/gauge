"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import {
  createNodeAction,
  createNoteAction,
  deleteNodeAction,
  deleteNoteAction,
  renameNodeAction,
} from "@/app/actions";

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
        router.refresh();
      }
    });
  return { pending, error, run };
}

export function AddNodeForm({ parentId, levelLabel }: { parentId: string | null; levelLabel: string }) {
  const [title, setTitle] = useState("");
  const { pending, error, run } = useAction();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(() => createNodeAction(title, parentId), () => setTitle(""));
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

export function NodeTitle({ id, title }: { id: string; title: string }) {
  const [value, setValue] = useState(title);
  const { error, run } = useAction();
  return (
    <div>
      <input
        aria-label="Title"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => value.trim() && value !== title && run(() => renameNodeAction(id, value))}
        className="w-full bg-transparent text-3xl font-semibold outline-none"
      />
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

export function DeleteNodeButton({ id, parentId }: { id: string; parentId: string | null }) {
  const router = useRouter();
  const { pending, error, run } = useAction();
  return (
    <span>
      <button
        disabled={pending}
        className="text-sm text-red-600 underline"
        onClick={() =>
          confirm("Delete this node, its notes and attached files?") &&
          run(() => deleteNodeAction(id), () => router.push(parentId ? `/node/${parentId}` : "/"))
        }
      >
        Delete
      </button>
      {error && <span role="alert" className="ml-2 text-sm text-red-600">{error}</span>}
    </span>
  );
}

export function AddNoteButton({ nodeId }: { nodeId: string }) {
  const { pending, error, run } = useAction();
  return (
    <span>
      <button disabled={pending} onClick={() => run(() => createNoteAction(nodeId))} className="rounded border px-3 py-1 text-sm">
        + New note
      </button>
      {error && <span role="alert" className="ml-2 text-sm text-red-600">{error}</span>}
    </span>
  );
}

export function DeleteNoteButton({ id, nodeId }: { id: string; nodeId: string }) {
  const { pending, run } = useAction();
  return (
    <button
      disabled={pending}
      className="text-xs text-neutral-400 hover:text-red-600"
      onClick={() => confirm("Delete this note?") && run(() => deleteNoteAction(id, nodeId))}
    >
      Delete note
    </button>
  );
}

export function DeleteFileButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      disabled={pending}
      className="text-xs text-neutral-400 hover:text-red-600"
      onClick={() =>
        confirm("Delete this file from cloud storage?") &&
        start(async () => {
          await fetch(`/api/files/${id}`, { method: "DELETE" });
          router.refresh();
        })
      }
    >
      Delete file
    </button>
  );
}
