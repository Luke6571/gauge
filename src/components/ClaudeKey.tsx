"use client";

import { useRef, useState } from "react";
import { deleteKeyAction, makeKeyAction } from "@/app/settings/actions";

/** Settings: the key that lets this person's own Claude read their notes and suggest links. */
export function ClaudeKey({ madeAt }: { madeAt: string | null }) {
  const [shown, setShown] = useState<{ key: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [sure, setSure] = useState(false);
  const replace = useRef<HTMLButtonElement>(null);
  // A key just made counts before the date it was made on arrives.
  const has = !!madeAt || !!shown;

  async function act<T>(action: () => Promise<{ ok: true; data: T } | { ok: false; error: string }>, then: (data: T) => void) {
    setBusy(true);
    setError("");
    setCopied(false);
    const res = await action().catch(() => ({ ok: false as const, error: "Couldn’t reach Gauge. Try again." }));
    setBusy(false);
    if (res.ok) then(res.data);
    else setError(res.error);
  }

  function make() {
    setSure(false);
    void act(makeKeyAction, (key) => setShown({ key, url: `${window.location.origin}/api/mcp` }));
  }

  const button = "gauge-pill disabled:opacity-40";
  return (
    <div className="space-y-3 text-sm">
      <p className="text-[var(--muted)]">
        {madeAt
          ? `Your key was made on ${new Date(madeAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.`
          : "Connect your own Claude, and it can read your notes and suggest links for you to approve."}
      </p>
      {shown && (
        <div className="space-y-3 rounded-2xl border border-[var(--border)] p-4">
          <p>Copy this key now. It won’t be shown again.</p>
          <code className="block break-all font-mono text-xs" data-testid="claude-key">{shown.key}</code>
          <p>
            Connector address: <code className="break-all font-mono text-xs">{shown.url}</code>
          </p>
          <button
            type="button"
            className={button}
            onClick={() => void navigator.clipboard.writeText(shown.key).then(() => setCopied(true), () => setError("Couldn’t copy. Select the key and copy it yourself."))}
          >
            {copied ? "Copied" : "Copy key"}
          </button>
        </div>
      )}
      <div className="flex gap-2">
        <button ref={replace} type="button" disabled={busy} aria-expanded={has ? sure : undefined} className={button} onClick={() => (has ? setSure(!sure) : make())}>
          {has ? "Replace" : "Make a key"}
        </button>
        {has && (
          <button type="button" disabled={busy} className={button} onClick={() => (setSure(false), void act(deleteKeyAction, () => setShown(null)))}>
            Turn off
          </button>
        )}
      </div>
      {sure && (
        <div role="alertdialog" aria-label="Replace your key?" className="flex flex-wrap items-center gap-2">
          <p className="mr-2">Claude stops working with the old key.</p>
          <button type="button" autoFocus className="gauge-skip" onClick={() => (setSure(false), replace.current?.focus())}>
            Keep it
          </button>
          <button type="button" disabled={busy} className="gauge-do gauge-danger disabled:opacity-40" onClick={make}>
            Replace key
          </button>
        </div>
      )}
      {error && <p role="alert" className="text-[var(--bad)]">{error}</p>}
    </div>
  );
}
