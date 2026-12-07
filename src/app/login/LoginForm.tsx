"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { APP_NAME } from "@/config/app";

const ERRORS: Record<string, string> = {
  "not-invited": "That account hasn’t been invited.",
  google: "Google sign-in didn’t finish. Try again.",
  link: "That sign-in or link didn’t work. Try again. If you used an emailed link, it may have expired, been used already, or been opened in a different browser from the one that asked for it.",
};

export function LoginForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const router = useRouter();
  const [message, setMessage] = useState(ERRORS[initialError ?? ""] ?? "");

  // Supabase can hand the session back after "#" in the address, which only the browser sees.
  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    if (!access_token || !refresh_token) return;
    window.history.replaceState(null, "", window.location.pathname);
    void createBrowserSupabase()
      .auth.setSession({ access_token, refresh_token })
      .then(({ error }) => {
        if (error) setMessage(ERRORS.link);
        else router.replace("/");
      });
  }, [router]);

  async function withGoogle() {
    setMessage("");
    const { error } = await createBrowserSupabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: "select_account" } },
    });
    if (error) setMessage(ERRORS.google);
  }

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
      <button type="button" onClick={() => void withGoogle()} className="w-full rounded border border-[var(--border)] px-3 py-2 hover:bg-[var(--chip)]">
        Continue with Google
      </button>
      <p className="my-4 text-center text-sm text-[var(--muted)]">or</p>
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
      {message && <p className="mt-4 text-sm text-[var(--muted)]">{message}</p>}
      <Link href="/privacy" className="mt-8 block text-center text-xs text-[var(--muted)] hover:text-[var(--ink)]">
        Privacy
      </Link>
    </main>
  );
}
