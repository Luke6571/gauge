import { useCallback, useRef, useState } from "react";

export type SaveResult = "saved" | "error" | "conflict";
export type SaveState = SaveResult | "unsaved" | "saving";

/**
 * Saves run one at a time, in order. The state is "saved" only when the latest edit is:
 * an earlier save finishing says nothing about what was changed since it was sent.
 */
export function useSaveQueue<T>(initial: T, send: (value: T) => Promise<SaveResult>) {
  const [state, setState] = useState<SaveState>("saved");
  const latest = useRef(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const edited = useCallback((value: T) => {
    latest.current = value;
    setState((s) => (s === "conflict" ? s : "unsaved"));
  }, []);

  const save = useCallback(
    (value: T) => {
      queue.current = queue.current.then(async () => {
        setState((s) => (s === "conflict" ? s : "saving"));
        // Offline, the request itself fails; the queue has to outlive that.
        const res = await send(value).catch((): SaveResult => "error");
        setState(res === "saved" && !Object.is(latest.current, value) ? "unsaved" : res);
      });
    },
    [send],
  );

  return { state, edited, save };
}
