"use client";

import { useState } from "react";
import { setDecayAction } from "@/app/settings/actions";

/** Settings: whether particles fade until they are excited again. Off unless turned on. */
export function DecayToggle({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function set(next: boolean) {
    setOn(next);
    setBusy(true);
    setError("");
    const res = await setDecayAction(next).catch(() => ({ ok: false as const }));
    setBusy(false);
    if (res.ok) return;
    setOn(!next);
    setError("Couldn’t save that. Try again.");
  }

  return (
    <div className="space-y-1 text-sm">
      <label className="flex items-baseline gap-2">
        <input type="checkbox" checked={on} disabled={busy} onChange={(e) => void set(e.target.checked)} />
        <span>
          Decay and Excite
          <span className="block text-[var(--muted)]">Particles you haven’t opened for months fade, until you excite them.</span>
        </span>
      </label>
      {error && <p role="alert" className="text-[var(--bad)]">{error}</p>}
    </div>
  );
}
