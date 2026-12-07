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
      setError("Couldn’t log out. Try again.");
      return;
    }
    for (const key of Object.keys(localStorage)) if (key.startsWith("gauge:")) localStorage.removeItem(key);
    go("/login");
  }

  return (
    <div className="flex items-center gap-2 text-sm">
      {error && <p role="alert" className="text-red-500">{error}</p>}
      <button type="button" disabled={busy} onClick={() => void signOut()} className="whitespace-nowrap rounded-md px-3 py-2 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-40">
        Log out
      </button>
    </div>
  );
}
