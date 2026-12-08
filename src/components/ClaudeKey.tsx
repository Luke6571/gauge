"use client";

import { useState } from "react";
import { deleteKeyAction, makeKeyAction } from "@/app/settings/actions";

/** Settings: the key that lets this person's own Claude read their notes and suggest links. */
export function ClaudeKey({ madeAt }: { madeAt: string | null }) {
  const [shown, setShown] = useState<{ key: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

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
    if (madeAt && !window.confirm("Replace your key? Claude stops working with the old one.")) return;
    void act(makeKeyAction, (key) => setShown({ key, url: `${window.location.origin}/api/mcp` }));
  }

  const button = "rounded bg-[var(--chip)] px-3 py-1.5 disabled:opacity-40";
  return (
    <div className="space-y-3 text-sm">
      <p className="text-[var(--muted)]">
        {madeAt
          ? `Your key was made on ${new Date(madeAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}.`
          : "Connect your own Claude, and it can read your notes and suggest links for you to approve."}
      </p>
      {shown && (
        <div className="space-y-2 rounded border border-[var(--border)] p-3">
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
        <button type="button" disabled={busy} className={button} onClick={make}>
          {madeAt ? "Replace" : "Make a key"}
        </button>
        {madeAt && (
          <button type="button" disabled={busy} className={button} onClick={() => void act(deleteKeyAction, () => setShown(null))}>
            Turn off
          </button>
        )}
      </div>
      {error && <p role="alert" className="text-[var(--bad)]">{error}</p>}
    </div>
  );
}
