import { useEffect, useRef } from "react";

/**
 * Debounced save of `value`; skips the initial value and flushes pending work on unmount.
 * Next hides recent pages instead of unmounting them, re-running effects when they are shown again: only a new value counts as a change.
 */
export function useAutosave<T>(value: T, save: (v: T) => void, delayMs = 1000): void {
  const seen = useRef(value);
  const pending = useRef<{ value: T } | null>(null);
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    if (Object.is(seen.current, value)) return;
    seen.current = value;
    pending.current = { value };
    const t = setTimeout(() => {
      pending.current = null;
      saveRef.current(value);
    }, delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);

  useEffect(
    () => () => {
      const left = pending.current;
      pending.current = null;
      if (left) saveRef.current(left.value);
    },
    [],
  );
}
