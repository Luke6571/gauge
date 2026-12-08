"use client";

import { useState, type FormEvent } from "react";
import { inviteAction, removeAction } from "@/app/settings/actions";
import type { Person } from "@/lib/people";

/** Settings, for the admin: who may use Gauge. */
export function PeopleList({ people }: { people: Person[] }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  async function run(action: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) {
    setBusy(true);
    setNote("");
    setError("");
    const res = await action().catch(() => ({ ok: false as const, error: "Couldn’t reach Gauge. Try again." }));
    setBusy(false);
    if (res.ok) setNote(done);
    else setError(res.error);
    return res.ok;
  }

  async function onInvite(e: FormEvent) {
    e.preventDefault();
    const who = email.trim();
    if (await run(() => inviteAction(who), `${who} can now sign in with Google. Send them this address: ${window.location.origin}`)) setEmail("");
  }

  function onRemove(p: Person) {
    if (!window.confirm(`Remove ${p.email}? Their notes are kept in case you invite them again.`)) return;
    void run(() => removeAction(p.id), `${p.email} was removed. If they have Gauge open, it can take up to an hour to stop.`);
  }

  return (
    <div className="space-y-3 text-sm">
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.id} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 truncate">{p.email}</span>
            <span className="text-[var(--muted)]">{p.isAdmin ? "You" : p.joined ? "Joined" : "Not signed in yet"}</span>
            {!p.isAdmin && (
              <button type="button" disabled={busy} aria-label={`Remove ${p.email}`} onClick={() => onRemove(p)} className="rounded px-2 py-1 text-[var(--bad)] hover:bg-[var(--chip)] disabled:opacity-40">
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      <form onSubmit={onInvite} className="flex gap-2">
        <input
          type="email"
          required
          aria-label="Email to invite"
          placeholder="Their Google email address"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="min-w-0 flex-1 rounded border border-[var(--border)] bg-transparent px-3 py-1.5"
        />
        <button disabled={busy} className="rounded bg-[var(--chip)] px-3 py-1.5 disabled:opacity-40">
          Invite
        </button>
      </form>
      {note && <p role="status" className="break-words text-[var(--muted)]">{note}</p>}
      {error && <p role="alert" className="text-[var(--bad)]">{error}</p>}
    </div>
  );
}
