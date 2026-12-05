"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { addInteractionAction, listInteractionsAction, removeInteractionAction, searchLinkTargetsAction } from "@/app/actions";
import type { Interaction } from "@/lib/interactions";
import { INTERACTION_LABEL, kindOfLevel, type InteractionKind } from "@/lib/particles";
import { LineSample } from "./map/LineSample";
import { ParticleGlyph } from "./ParticleGlyph";

/** Fired (with the particle's id) when its text was saved, so its list re-reads what the text made. */
export const INTERACTIONS_CHANGED = "gauge:interactions-changed";

const ORIGIN: Record<Interaction["origin"], string> = { text: "in text", manual: "by hand", ai: "suggested by AI" };
const KINDS: InteractionKind[] = ["strong", "em", "weak", "higgs"];

/** Every interaction of a particle, grouped by kind, with + Add and remove for hand-made ones. */
export function Interactions({ nodeId, initial }: { nodeId: string; initial: Interaction[] }) {
  const router = useRouter();
  const [list, setList] = useState(initial);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function reload() {
    const res = await listInteractionsAction(nodeId);
    if (res.ok) setList(res.data);
    router.refresh();
  }

  useEffect(() => {
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== nodeId) return;
      void listInteractionsAction(nodeId).then((res) => res.ok && setList(res.data));
    };
    window.addEventListener(INTERACTIONS_CHANGED, onChange);
    return () => window.removeEventListener(INTERACTIONS_CHANGED, onChange);
  }, [nodeId]);

  async function add(targetId: string) {
    setError(null);
    const res = await addInteractionAction(nodeId, targetId);
    if (!res.ok) return setError(res.error);
    setAdding(false);
    await reload();
  }

  async function remove(id: string) {
    setError(null);
    const res = await removeInteractionAction(id);
    if (!res.ok) return setError(res.error);
    await reload();
  }

  return (
    <section aria-label="Interactions" className="space-y-2 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-mono text-xs uppercase tracking-wide text-[var(--muted)]">
          Interactions{list.length ? ` · ${list.length}` : ""}
        </h2>
        {!adding && (
          <button onClick={() => setAdding(true)} className="text-[var(--muted)] hover:text-[var(--ink)]">
            + Add
          </button>
        )}
      </div>
      {adding && <AddPicker nodeId={nodeId} onPick={add} onClose={() => setAdding(false)} />}
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
      {list.length === 0 ? (
        <p className="text-[var(--muted)]">No interactions yet.</p>
      ) : (
        KINDS.filter((k) => list.some((i) => i.kind === k)).map((kind) => (
          <div key={kind}>
            <p className="flex items-center gap-2 text-xs text-[var(--muted)]">
              <LineSample kind={kind} colour="currentColor" />
              {INTERACTION_LABEL[kind]}
            </p>
            <ul>
              {list
                .filter((i) => i.kind === kind)
                .map((i) => (
                  <li key={i.id} className="group flex items-center gap-2 py-0.5 pl-2">
                    <span aria-label={i.direction === "out" ? "to" : "from"} className="w-3 text-[var(--muted)]">
                      {i.direction === "out" ? "→" : "←"}
                    </span>
                    <ParticleGlyph kind={i.other.kind} size={12} />
                    <Link href={`/node/${i.other.id}`} className="gauge-link">
                      {i.other.title}
                    </Link>
                    <span className="text-xs text-[var(--muted)]" title={i.text ? `“${i.text}”` : undefined}>
                      · {ORIGIN[i.origin]}
                    </span>
                    {i.origin !== "text" && (
                      <button
                        aria-label={`Remove interaction with ${i.other.title}`}
                        onClick={() => remove(i.id)}
                        className="ml-auto px-1 text-[var(--muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-600"
                      >
                        ×
                      </button>
                    )}
                  </li>
                ))}
            </ul>
          </div>
        ))
      )}
    </section>
  );
}

function AddPicker({ nodeId, onPick, onClose }: { nodeId: string; onPick: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ id: string; title: string; level: Parameters<typeof kindOfLevel>[0] }[]>([]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const res = await searchLinkTargetsAction(query, nodeId);
      if (!cancelled && res.ok)
        setResults(res.data.filter((r) => !r.heading).map((r) => ({ id: r.nodeId, title: r.nodeTitle, level: r.level })));
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, nodeId]);

  return (
    <div className="rounded border border-[var(--border)] p-2">
      <input
        type="search"
        autoFocus
        aria-label="Find a particle to interact with"
        placeholder="Find a particle to interact with…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
          if (e.key === "Enter" && results[0]) {
            e.preventDefault();
            onPick(results[0].id);
          }
        }}
        className="mb-1 w-full rounded border border-[var(--border)] bg-transparent px-2 py-1 outline-none"
      />
      <ul role="listbox" className="max-h-56 overflow-y-auto">
        {results.map((r) => (
          <li
            key={r.id}
            role="option"
            aria-selected={false}
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(r.id);
            }}
            className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 hover:bg-[var(--chip)]"
          >
            <ParticleGlyph kind={kindOfLevel(r.level)} size={12} />
            {r.title}
          </li>
        ))}
        {!results.length && <li className="px-2 py-1 text-[var(--muted)]">No matching particles</li>}
      </ul>
      <button onClick={onClose} className="mt-1 text-xs text-[var(--muted)]">
        Cancel
      </button>
    </div>
  );
}
