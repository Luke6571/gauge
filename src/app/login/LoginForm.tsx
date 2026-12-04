"use client";

import { useState, type FormEvent } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { APP_NAME } from "@/config/app";

export function LoginForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState(initialError === "not-allowed" ? "That account is not allowed." : "");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setStatus("sending");
    const { error } = await createBrowserSupabase().auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) {
      setStatus("error");
      setMessage(error.message);
    } else {
      setStatus("sent");
      setMessage("Check your email for a sign-in link.");
    }
  }

  return (
    <main className="mx-auto mt-32 max-w-sm p-6">
      <h1 className="mb-6 text-2xl font-semibold">{APP_NAME}</h1>
      <form onSubmit={onSubmit} className="flex flex-col gap-3">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="rounded border px-3 py-2"
        />
        <button disabled={status === "sending"} className="rounded bg-black px-3 py-2 text-white disabled:opacity-50">
          {status === "sending" ? "Sending…" : "Email me a sign-in link"}
        </button>
      </form>
      {message && <p className="mt-4 text-sm text-neutral-600">{message}</p>}
    </main>
  );
}
