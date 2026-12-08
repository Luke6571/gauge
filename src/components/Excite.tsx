"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { exciteAction } from "@/app/actions";
import type { ExciteState } from "@/lib/halflife";

/** "Decaying · 52%" and the Excite button; a decaying particle needs two Excites a week apart. */
export function Excite({ id, initial, compact = false }: { id: string; initial: ExciteState; compact?: boolean }) {
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const excite = () =>
    start(async () => {
      const res = await exciteAction(id);
      if (!res.ok) return setMessage(res.error);
      setState(res.data);
      setMessage(res.data.decaying ? "1 of 2 — Excite again in a week" : "Fully excited");
      router.refresh();
    });
  if (!state.decaying && !message) return null;
  return (
    <span className="inline-flex items-center gap-2 text-sm normal-case tracking-normal">
      {state.decaying && !compact && <span className="font-mono text-xs text-[var(--warn)]">Decaying · {Math.floor(state.freshness * 100)}%</span>}
      {state.decaying && (
        <button type="button" disabled={pending} onClick={excite} className="rounded border border-amber-500/60 px-2 py-0.5 text-xs text-[var(--ink)] hover:bg-amber-500/10 disabled:opacity-50">
          {state.pendingSince ? "Excite (1 of 2)" : "Excite"}
        </button>
      )}
      {message && (
        <span role="status" className="text-xs text-[var(--muted)]">
          {message}
        </span>
      )}
    </span>
  );
}
