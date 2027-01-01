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
  const [sure, setSure] = useState<string | null>(null);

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
    setSure(null);
    void run(() => removeAction(p.id), `${p.email} was removed. If they have Gauge open, it can take up to an hour to stop.`);
  }

  return (
    <div className="space-y-3 text-sm">
      <ul className="space-y-2">
        {people.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="min-w-0 flex-1 truncate">{p.email}</span>
            <span className="text-[var(--muted)]">{p.isAdmin ? "You" : p.joined ? "Joined" : "Not signed in yet"}</span>
            {!p.isAdmin && (
              <button type="button" id={`remove-${p.id}`} disabled={busy} aria-label={`Remove ${p.email}`} aria-expanded={sure === p.id} onClick={() => setSure(sure === p.id ? null : p.id)} className="gauge-skip text-[var(--bad)]! disabled:opacity-40">
                Remove
              </button>
            )}
            {sure === p.id && (
              <div role="alertdialog" aria-label={`Remove ${p.email}?`} className="flex w-full flex-wrap items-center justify-end gap-2 pb-2">
                <p className="mr-auto text-[var(--muted)]">Their notes are kept in case you invite them again.</p>
                <button type="button" autoFocus onClick={() => (setSure(null), document.getElementById(`remove-${p.id}`)?.focus())} className="gauge-skip">
                  Keep them
                </button>
                <button type="button" disabled={busy} onClick={() => onRemove(p)} className="gauge-do gauge-danger disabled:opacity-40">
                  Remove person
                </button>
              </div>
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
          className="gauge-box min-w-0 flex-1"
        />
        <button disabled={busy} className="gauge-do disabled:opacity-40">
          Invite
        </button>
      </form>
      {note && <p role="status" className="break-words text-[var(--muted)]">{note}</p>}
      {error && <p role="alert" className="text-[var(--bad)]">{error}</p>}
    </div>
  );
}
