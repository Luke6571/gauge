"use client";

import { useEffect, useState } from "react";
import { moveTargetsAction } from "@/app/actions";
import type { Move, MoveTarget } from "@/lib/moves";
import { Box } from "./FieldBox";

export const MOVE_LABEL: Record<Move, string> = { deconfine: "Deconfine", hadronize: "Hadronize", confine: "Confine into…", tunnel: "Tunnel to…" };

/** What each move does, said plainly. */
export function explainMove(move: Move, field: string): string {
  if (move === "deconfine") return `Leaves its hadron and becomes a lepton of ${field}.`;
  if (move === "hadronize") return `Becomes a hadron of ${field}; its neutrinos come along.`;
  if (move === "confine") return "Joins a hadron and becomes one of its quarks.";
  return "Moves to another field (a quark arrives as a lepton; a hadron brings what it holds).";
}

/** Confine into… and Tunnel to…: choose where the particle goes. */
export function MoveBox({ id, move, anchor, onGo, onClose }: { id: string; move: "confine" | "tunnel"; anchor: DOMRect; onGo: (targetId: string) => void; onClose: () => void }) {
  const [targets, setTargets] = useState<MoveTarget[] | null>(null);
  const [target, setTarget] = useState("");
  const [error, setError] = useState<string | null>(null);
  const confine = move === "confine";
  useEffect(() => {
    let cancelled = false;
    moveTargetsAction(id, move).then((res) => {
      if (cancelled) return;
      if (!res.ok) return setError(res.error);
      setTargets(res.data);
      setTarget(res.data[0]?.id ?? "");
    });
    return () => {
      cancelled = true;
    };
  }, [id, move]);

  return (
    <Box label={confine ? "Confine into" : "Tunnel to"} anchor={anchor} width={300} onClose={onClose}>
      {error ? (
        <p role="alert" className="text-[var(--bad)]">
          {error}
        </p>
      ) : !targets ? (
        <p className="text-[var(--muted)]">Loading…</p>
      ) : !targets.length ? (
        <p className="text-[var(--muted)]">{confine ? "There are no hadrons yet." : "There is no other field yet."}</p>
      ) : (
        <div className="flex items-center gap-2">
          <select
            autoFocus
            aria-label={confine ? "Hadron to confine into" : "Field to tunnel to"}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-1"
          >
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.where ? `${t.title} — ${t.where}` : t.title}
              </option>
            ))}
          </select>
          <button type="button" onClick={() => onGo(target)} className="rounded bg-[var(--ink)] px-3 py-1 text-[var(--bg)]">
            {confine ? "Confine" : "Tunnel"}
          </button>
        </div>
      )}
    </Box>
  );
}
