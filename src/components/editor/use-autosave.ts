import { useEffect, useRef } from "react";

/** Debounced save of `value`; skips the initial value and flushes pending work on unmount. */
export function useAutosave<T>(value: T, save: (v: T) => void, delayMs = 1000): void {
  const first = useRef(true);
  const pending = useRef<{ value: T } | null>(null);
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    pending.current = { value };
    const t = setTimeout(() => {
      pending.current = null;
      saveRef.current(value);
    }, delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);

  useEffect(
    () => () => {
      if (pending.current) saveRef.current(pending.current.value);
    },
    [],
  );
}
