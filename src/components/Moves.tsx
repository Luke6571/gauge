"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { moveAction, moveTargetsAction } from "@/app/actions";
import { movesFor, type Move, type MoveTarget } from "@/lib/moves";
import type { ParticleKind } from "@/lib/particles";
import { TREE_CHANGED } from "./Sidebar";
import { pushUndo } from "./UndoHost";
import { startMove } from "@/lib/pending-moves";

const LABEL: Record<Move, string> = { deconfine: "Deconfine", hadronize: "Hadronize", confine: "Confine into…", tunnel: "Tunnel to…" };

/** What each move does, said plainly. */
function explain(move: Move, field: string): string {
  if (move === "deconfine") return `Leaves its hadron and becomes a lepton of ${field}.`;
  if (move === "hadronize") return `Becomes a hadron of ${field}; its neutrinos come along.`;
  if (move === "confine") return "Joins a hadron and becomes one of its quarks.";
  return "Moves to another field (a quark arrives as a lepton; a hadron brings what it holds).";
}

/** Deconfine, Hadronize, Confine into…, Tunnel to…: change where a particle sits, in physics terms. */
export function Moves({ id, kind, field }: { id: string; kind: ParticleKind; field: string }) {
  const router = useRouter();
  const [choosing, setChoosing] = useState<{ move: "confine" | "tunnel"; targets: MoveTarget[] } | null>(null);
  const [target, setTarget] = useState("");
  const [help, setHelp] = useState<Move | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const list = movesFor(kind);
  if (!list.length) return null;

  const go = (move: Move, targetId?: string) =>
    start(async () => {
      setError(null);
      const settle = startMove();
      const res = await moveAction(id, move, targetId).finally(settle);
      if (!res.ok) return setError(res.error);
      pushUndo(res.data);
      setChoosing(null);
      window.dispatchEvent(new Event(TREE_CHANGED));
      router.refresh();
    });
  const choose = (move: "confine" | "tunnel") =>
    start(async () => {
      setError(null);
      const res = await moveTargetsAction(id, move);
      if (!res.ok) return setError(res.error);
      setTarget(res.data[0]?.id ?? "");
      setChoosing({ move, targets: res.data });
    });

  return (
    <section aria-label="Moves" className="space-y-1.5 text-sm normal-case tracking-normal">
      <div className="flex flex-wrap gap-2">
        {list.map((m) => (
          <button
            key={m}
            type="button"
            disabled={pending}
            onMouseEnter={() => setHelp(m)}
            onMouseLeave={() => setHelp((h) => (h === m ? null : h))}
            onFocus={() => setHelp(m)}
            onBlur={() => setHelp((h) => (h === m ? null : h))}
            onClick={() => (m === "confine" || m === "tunnel" ? choose(m) : go(m))}
            className={`rounded border px-2.5 py-1 disabled:opacity-50 ${choosing?.move === m ? "border-[var(--ink)]" : "border-[var(--border)] hover:bg-[var(--chip)]"}`}
          >
            {LABEL[m]}
          </button>
        ))}
      </div>
      {choosing ? (
        choosing.targets.length ? (
          <div className="flex items-center gap-2">
            <select
              aria-label={choosing.move === "confine" ? "Hadron to confine into" : "Field to tunnel to"}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              className="flex-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1"
            >
              {choosing.targets.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.where ? `${t.title} — ${t.where}` : t.title}
                </option>
              ))}
            </select>
            <button type="button" disabled={pending || !target} onClick={() => go(choosing.move, target)} className="rounded bg-[var(--ink)] px-3 py-1 text-[var(--bg)] disabled:opacity-50">
              {choosing.move === "confine" ? "Confine" : "Tunnel"}
            </button>
            <button type="button" onClick={() => setChoosing(null)} className="px-2 py-1 text-[var(--muted)]">
              Cancel
            </button>
          </div>
        ) : (
          <p className="text-[var(--muted)]">{choosing.move === "confine" ? "There are no hadrons yet." : "There is no other field yet."}</p>
        )
      ) : (
        <p className="min-h-4 text-xs text-[var(--muted)]">{help ? explain(help, field) : ""}</p>
      )}
      {error && (
        <p role="alert" className="text-red-600">
          {error}
        </p>
      )}
    </section>
  );
}
