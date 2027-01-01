"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { acceptLinkAction, acceptPageAction, rejectLinkAction, rejectPageAction } from "@/app/actions";
import { useTheme } from "../use-theme";
import { Dipole } from "./dipole";

type Colour = { dark: string; light: string };
export type ReviewItem = {
  kind: "link" | "page";
  id: string;
  /** The line over the left side, and the page it is about. */
  from: string;
  fromId: string | null;
  before: string;
  phrase: string;
  after: string;
  to: string;
  target: string;
  why: string;
  colours: [Colour, Colour];
  /** False when the phrase has gone from its page. */
  canAccept: boolean;
  /** What the queue along the bottom calls it. */
  name: string;
};

const accept = { link: acceptLinkAction, page: acceptPageAction };
const reject = { link: rejectLinkAction, page: rejectPageAction };
const SHOW = 1000; // ms the answer is drawn for

/** Claude's suggestions, one at a time: the words, what they would join, and the field between them. */
export function ReviewQueue({ items }: { items: ReviewItem[] }) {
  const router = useRouter();
  const theme = useTheme();
  const [done, setDone] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  // One lock for the whole page: accepting rewrites a page, so two at once could undo each other.
  const [busy, setBusy] = useState<"one" | "all" | null>(null);
  const [error, setError] = useState("");
  const main = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const picture = useRef<Dipole | null>(null);
  const left = items.filter((i) => !done.includes(i.id));
  const item = left.find((i) => i.id === chosen) ?? left[0];

  useEffect(() => {
    const box = main.current;
    const el = canvas.current;
    if (!box || !el || !item) return;
    const css = getComputedStyle(box);
    const d = new Dipole(el, box, item.colours.map((c) => c[theme]) as [string, string], css.getPropertyValue("--ink").trim(), item.kind === "page");
    picture.current = d;
    d.show();
    const watch = new ResizeObserver(() => d.draw());
    watch.observe(box);
    void document.fonts.ready.then(() => d.draw());
    return () => {
      watch.disconnect();
      d.stop();
      if (picture.current === d) picture.current = null;
    };
  }, [item, theme]);

  async function answer(yes: boolean) {
    if (busy || !item) return;
    setBusy("one");
    setError("");
    picture.current?.answer(yes);
    const still = matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const [res] = await Promise.all([(yes ? accept : reject)[item.kind](item.id), new Promise((r) => setTimeout(r, still ? 0 : SHOW))]);
    setBusy(null);
    if (!res.ok) {
      setError(res.error);
      return picture.current?.show();
    }
    setDone((d) => [...d, item.id]);
    router.refresh();
  }

  /** Accept every suggestion that can be, one after another; stops at the first that fails. */
  async function acceptAll() {
    if (busy) return;
    setBusy("all");
    setError("");
    // Pages first, so a link suggested to a new page could follow later.
    for (const i of left.filter((x) => x.canAccept).sort((a, b) => Number(b.kind === "page") - Number(a.kind === "page"))) {
      const res = await accept[i.kind](i.id);
      if (!res.ok) {
        setError(res.error);
        break;
      }
      setDone((d) => [...d, i.id]);
    }
    setBusy(null);
    router.refresh();
  }

  if (!item) {
    return (
<Clear />
    );
  }
  const [c1, c2] = item.colours.map((c) => c[theme]);
  return (
    <div ref={main} className="flex flex-1 flex-col">
      <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <div data-testid="review-item" className="relative flex flex-wrap justify-between gap-x-[8%] gap-y-24 pt-[9vh]">
        <section className="min-w-0 max-w-[560px] flex-[1_1_300px]">
          <p className="mb-4 text-[17px] text-[var(--muted)]" data-text>
            {item.fromId ? (
              <Link href={`/node/${item.fromId}`} className="hover:text-[var(--ink)]">
                {item.from}
              </Link>
            ) : (
              item.from
            )}
          </p>
          <p className="font-serif text-[clamp(26px,2.7vw,40px)] leading-[1.35] [overflow-wrap:anywhere]" data-text>
            {item.before}
            <span data-phrase className="border-b-[3px] border-dotted" style={{ color: c1 }}>
              {item.phrase}
            </span>
            {item.after}
          </p>
          {!item.canAccept && (
            <p className="mt-4 text-[var(--warn)]" data-text>
              These words are no longer in the particle.
            </p>
          )}
        </section>
        <section className="min-w-0 flex-[0_1_310px] max-md:ml-11 md:pt-[17vh]">
          <p className="mb-3 text-[17px] text-[var(--muted)]" data-text>
            {item.to}
          </p>
          <h2 data-target data-text className="font-serif text-[clamp(28px,2.7vw,40px)] font-semibold leading-[1.15] [overflow-wrap:anywhere]" style={{ color: c2 }}>
            {item.target}
          </h2>
          {item.why && (
            <p className="mt-4 text-lg leading-relaxed" data-text>
              {item.why}
            </p>
          )}
          <div className="mt-7 flex flex-wrap gap-2.5" data-text>
            {item.canAccept && (
              <button type="button" disabled={!!busy} onClick={() => void answer(true)} className="min-h-12 rounded-full bg-[var(--ink)] px-7 text-lg font-semibold text-[var(--bg)] disabled:opacity-60">
                Accept
              </button>
            )}
            <button type="button" disabled={!!busy} onClick={() => void answer(false)} className="min-h-12 rounded-full border-[1.5px] border-[var(--ink)] px-6 text-lg font-medium disabled:opacity-60">
              Reject
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-[var(--bad)]" data-text>
              {error}
            </p>
          )}
        </section>
      </div>
      <div className="relative mt-auto flex flex-wrap items-center gap-x-6 gap-y-1 pt-16" data-text>
        <ul aria-label="Waiting" className="flex max-h-32 min-w-0 flex-1 flex-wrap gap-x-6 overflow-y-auto">
          {left.map((i) => (
            <li key={i.id}>
              <button
                type="button"
                aria-current={i.id === item.id || undefined}
                disabled={!!busy}
                onClick={() => {
                  setError("");
                  setChosen(i.id);
                }}
                className="min-h-11 text-left text-[var(--muted)] hover:text-[var(--ink)] aria-[current]:text-[var(--ink)] aria-[current]:underline aria-[current]:decoration-2 aria-[current]:underline-offset-[6px]"
              >
                {i.name}
              </button>
            </li>
          ))}
        </ul>
        {left.some((i) => i.canAccept) && (
          <button type="button" disabled={!!busy} onClick={() => void acceptAll()} className="min-h-11 underline underline-offset-[5px] disabled:opacity-60">
            {busy === "all" ? "Accepting…" : "Accept all"}
          </button>
        )}
      </div>
    </div>
  );
}

const REQUEST = "Go through my new notes in Gauge and suggest links.";

/** Nothing to look at: says so, and hands over the words that would change that. */
function Clear() {
  const [copied, setCopied] = useState(false);
  return (
    <div className="grid flex-1 place-items-center pb-[12vh] text-center">
      <div className="max-w-md">
        <svg width="220" height="72" viewBox="0 0 220 72" fill="none" aria-hidden="true" className="gauge-pair mx-auto">
          <path d="M44 36 q8 -16 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" stroke="var(--link)" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="32" cy="36" r="9" fill="var(--accent)" />
          <circle cx="188" cy="36" r="9" fill="var(--link)" />
        </svg>
        <p className="mt-6 font-serif text-4xl leading-tight">All clear</p>
        <p className="mt-3 text-[17px] leading-relaxed text-[var(--muted)]">When Claude finds two notes of yours that belong together, it asks you here first. To set it looking, say:</p>
        <button
          type="button"
          onClick={() => void navigator.clipboard.writeText(REQUEST).then(() => setCopied(true), () => undefined)}
          className="gauge-lamp mt-6 w-full px-5 py-4 text-left"
        >
          <span className="block font-serif text-lg leading-snug">“{REQUEST}”</span>
          <span className="mt-1.5 block text-sm text-[var(--muted)]" aria-live="polite">{copied ? "Copied" : "Click to copy"}</span>
        </button>
      </div>
    </div>
  );
}
