"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createBrowserSupabase } from "@/lib/supabase/client";
import { APP_NAME } from "@/config/app";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/components/use-theme";
import { Chamber, NOTES } from "./chamber";

const ERRORS: Record<string, string> = {
  "not-invited": "That account hasn’t been invited.",
  google: "Google sign-in didn’t finish. Try again.",
  link: "That sign-in or link didn’t work. Try again. If you used an emailed link, it may have expired, been used already, or been opened in a different browser from the one that asked for it.",
};

export function LoginForm({ initialError }: { initialError?: string }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [byEmail, setByEmail] = useState(false);
  const [open, setOpen] = useState(0);
  const theme = useTheme();
  const canvas = useRef<HTMLCanvasElement>(null);
  const sign = useRef<HTMLButtonElement>(null);
  const chamber = useRef<Chamber | null>(null);
  const router = useRouter();

  const read = (i: number) => {
    if (chamber.current) chamber.current.open = i;
    setOpen(i);
  };
  useEffect(() => {
    const el = canvas.current!;
    const c = new Chamber(el, getComputedStyle(el).fontFamily, (i) => {
      c.open = i;
      setOpen(i);
    });
    chamber.current = c;
    return () => c.stop();
  }, []);
  useEffect(() => {
    if (!chamber.current) return;
    chamber.current.theme = theme;
    chamber.current.sign = sign.current;
  }, [theme, open]);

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
    <main className="relative h-screen min-h-[640px] overflow-hidden" style={{ background: "radial-gradient(circle at 60% 51%, var(--glow), var(--bg) 62%)" }}>
      <h1 className="sr-only">{APP_NAME}: one idea leads to another</h1>
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 h-full w-full touch-none font-serif" />
      <div className="pointer-events-none absolute left-5 top-5 flex items-center gap-2.5 font-serif text-[26px] font-semibold md:left-8">
        <svg width="28" height="28" viewBox="0 0 26 26" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M2 4 L13 13 L2 22" />
          <path d="M13 13 q1.5 -3 3 -1.5 t3 -1.5 t3 -1.5 t3 -1.5" />
          <circle cx="13" cy="13" r="2.4" fill="currentColor" />
        </svg>
        {APP_NAME}
      </div>
      <div className="absolute right-5 top-4 md:right-7">
        <ThemeToggle />
      </div>
      {NOTES.map((n, i) =>
        n.title ? (
          <button key={n.title} type="button" className="sr-only" onClick={() => read(i)}>
            Read {n.title.slice(0, -1)}
          </button>
        ) : null,
      )}
      {!open && (
        <button
          ref={sign}
          type="button"
          onClick={() => void withGoogle()}
          className="absolute left-[60%] top-[51%] flex items-center justify-center rounded-full bg-[var(--ink)] text-center font-semibold leading-tight text-[var(--bg)] transition-transform hover:scale-105 motion-reduce:transition-none"
        >
          Sign in with
          <br />
          Google
        </button>
      )}
      {open > 0 && (
        <div className="absolute inset-x-[8%] bottom-28 flex flex-wrap justify-center gap-x-7 gap-y-3 text-[17px]">
          <p className="sr-only" role="status">
            {NOTES[open].t}
          </p>
          <button type="button" onClick={() => read(NOTES[open].next)} className="min-h-12 rounded-full bg-[var(--ink)] px-6 font-semibold text-[var(--bg)]">
            Follow the link to {NOTES[NOTES[open].next].title.slice(0, -1)}
          </button>
          <button type="button" onClick={() => read(0)} className="min-h-12 px-2 underline underline-offset-4">
            Close
          </button>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-5 bottom-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-1 md:inset-x-8 md:bottom-6 [&>*]:pointer-events-auto">
        <div className={`max-w-[400px] ${open ? "invisible" : ""}`}>
          {message && (
            <p role="status" className="mb-3 font-semibold">
              {message}
            </p>
          )}
          {byEmail ? (
            <form onSubmit={onSubmit} className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                autoFocus
                aria-label="Your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-11 w-52 rounded-full border border-[var(--muted)] bg-[var(--bg)] px-4"
              />
              <button disabled={status === "sending"} className="min-h-11 rounded-full bg-[var(--ink)] px-5 font-semibold text-[var(--bg)] disabled:opacity-50">
                {status === "sending" ? "Sending…" : "Email me a sign-in link"}
              </button>
            </form>
          ) : (
            <p className="text-[15px] leading-normal md:text-[17px]">
              {APP_NAME} is an invite-only notebook for studying. Link any words to another page, and watch what you know join up. Click a line to read it.
            </p>
          )}
          <p className="flex gap-6 text-[15px] text-[var(--muted)]">
            <button type="button" onClick={() => setByEmail(!byEmail)} className="min-h-11 underline underline-offset-4 hover:text-[var(--ink)]">
              {byEmail ? "Back" : "Sign in by email"}
            </button>
            <Link href="/privacy" className="flex min-h-11 items-center underline underline-offset-4 hover:text-[var(--ink)]">
              Privacy
            </Link>
          </p>
        </div>
        <label className="flex min-h-11 items-center gap-3.5">
          Magnetic field
          <input
            type="range"
            min={35}
            max={120}
            defaultValue={100}
            onChange={(e) => {
              if (chamber.current) chamber.current.field = Number(e.currentTarget.value);
            }}
            className="w-32 accent-[var(--ink)] md:w-44"
          />
        </label>
      </div>
    </main>
  );
}
