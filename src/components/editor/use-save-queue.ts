import { useCallback, useRef, useState } from "react";

export type SaveResult = "saved" | "error" | "conflict";
export type SaveState = SaveResult | "unsaved" | "saving";

/** How long a save that failed waits before each new try; the last one repeats. */
export const RETRY_MS = [3_000, 8_000, 20_000, 60_000];

/**
 * Saves run one at a time, in order. The state is "saved" only when the latest edit is:
 * an earlier save finishing says nothing about what was changed since it was sent.
 *
 * A save that fails is tried again by itself, also after its note has left the screen, and at once when the
 * connection is back. Only the latest edit is ever tried again, and never once the note was changed somewhere else.
 * The state stays "error" until something is saved, so what says so doesn't flicker.
 */
export function useSaveQueue<T>(initial: T, send: (value: T) => Promise<SaveResult>) {
  const [state, setState] = useState<SaveState>("saved");
  const latest = useRef(initial);
  const conflict = useRef(false);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const edited = useCallback((value: T) => {
    latest.current = value;
    setState((s) => (s === "conflict" || s === "error" ? s : "unsaved"));
  }, []);

  const save = useCallback(
    (value: T) => {
      const stale = () => conflict.current || !Object.is(latest.current, value);
      const attempt = (tries: number) => {
        queue.current = queue.current.then(async () => {
          // A newer edit has its own save; this one would only put the older text back.
          if (tries && stale()) return;
          setState((s) => (s === "conflict" || s === "error" ? s : "saving"));
          // Offline, the request itself fails; the queue has to outlive that.
          const res = await send(value).catch((): SaveResult => "error");
          if (res === "conflict") conflict.current = true;
          setState(conflict.current ? "conflict" : res === "saved" && !Object.is(latest.current, value) ? "unsaved" : res);
          if (res === "error" && !stale()) later(tries);
        });
      };
      const later = (tries: number) => {
        const again = () => {
          clearTimeout(timer);
          window.removeEventListener("online", again);
          attempt(tries + 1);
        };
        const timer = setTimeout(again, RETRY_MS[Math.min(tries, RETRY_MS.length - 1)]);
        window.addEventListener("online", again);
      };
      attempt(0);
    },
    [send],
  );

  return { state, edited, save };
}
