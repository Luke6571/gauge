"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { acceptLinkAction, acceptPageAction, rejectLinkAction, rejectPageAction } from "@/app/actions";

type Kind = "link" | "page";
const accept = { link: acceptLinkAction, page: acceptPageAction };
const reject = { link: rejectLinkAction, page: rejectPageAction };

// One lock for the whole Review page: accepting rewrites a page, so two at once could undo each other.
const Busy = createContext<[boolean, (b: boolean) => void]>([false, () => {}]);
export function ReviewBusyProvider({ children }: { children: ReactNode }) {
  const state = useState(false);
  return <Busy.Provider value={state}>{children}</Busy.Provider>;
}

/** Accept / Reject for one suggestion. `canAccept` is false when the phrase has gone from the page. */
export function ReviewButtons({ kind, id, canAccept = true }: { kind: Kind; id: string; canAccept?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useContext(Busy);
  const [error, setError] = useState("");
  const act = async (fn: (id: string) => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(true);
    setError("");
    const res = await fn(id);
    setBusy(false);
    if (!res.ok) setError(res.error ?? "Something went wrong");
    else router.refresh();
  };
  return (
    <span className="flex shrink-0 items-center gap-2">
      {canAccept && (
        <button disabled={busy} className="rounded bg-violet-600 px-2 py-0.5 text-white disabled:opacity-50" onClick={() => act(accept[kind])}>
          ✓ Accept
        </button>
      )}
      <button disabled={busy} className="rounded border border-[var(--border)] px-2 py-0.5 disabled:opacity-50" onClick={() => act(reject[kind])}>
        ✕ Reject
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}

/** Accept every listed suggestion, one after another; stops at the first that fails. */
export function AcceptAll({ links, pages }: { links: string[]; pages: string[] }) {
  const router = useRouter();
  const [busy, setBusy] = useContext(Busy);
  const [error, setError] = useState("");
  if (!links.length && !pages.length) return null;
  const run = async () => {
    setBusy(true);
    setError("");
    // Pages first, so a link suggested to a new page could follow later.
    for (const [kind, ids] of [["page", pages], ["link", links]] as const) {
      for (const id of ids) {
        const res = await accept[kind](id);
        if (!res.ok) {
          setError(res.error);
          setBusy(false);
          router.refresh();
          return;
        }
      }
    }
    setBusy(false);
    router.refresh();
  };
  return (
    <span className="flex items-center gap-2">
      <button disabled={busy} className="rounded bg-violet-600 px-3 py-1 text-sm text-white disabled:opacity-50" onClick={run}>
        {busy ? "Accepting…" : "Accept all"}
      </button>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
