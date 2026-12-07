"use client";

import { useState } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";

// A full load, not a soft navigation: it also drops the screens Next keeps in the browser for a few minutes.
const load = (url: string) => window.location.assign(url);

/** Signs out this browser and leaves nothing of this person's behind in it. */
export function SignOut({ go = load }: { go?: (url: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function signOut() {
    setBusy(true);
    setError("");
    const failed = await createBrowserSupabase()
      .auth.signOut({ scope: "local" })
      .then((r) => !!r.error, () => true);
    if (failed) {
      setBusy(false);
      setError("Couldn’t sign out. Try again.");
      return;
    }
    for (const key of Object.keys(localStorage)) if (key.startsWith("gauge:")) localStorage.removeItem(key);
    go("/login");
  }

  return (
    <div className="space-y-2 text-sm">
      <button type="button" disabled={busy} onClick={() => void signOut()} className="rounded bg-[var(--chip)] px-3 py-1.5 disabled:opacity-40">
        Sign out
      </button>
      {error && <p role="alert" className="text-red-500">{error}</p>}
    </div>
  );
}
