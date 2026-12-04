// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { useAutosave } from "./use-autosave";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useAutosave", () => {
  it("saves once, with the latest value, after the delay", () => {
    const save = vi.fn();
    const { rerender } = renderHook(({ v }) => useAutosave(v, save, 1000), { initialProps: { v: "a" } });
    rerender({ v: "ab" });
    rerender({ v: "abc" });
    vi.advanceTimersByTime(999);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("abc");
  });
  it("does not save the initial value", () => {
    const save = vi.fn();
    renderHook(() => useAutosave("x", save, 1000));
    vi.advanceTimersByTime(5000);
    expect(save).not.toHaveBeenCalled();
  });
  it("flushes a pending change on unmount", () => {
    const save = vi.fn();
    const { rerender, unmount } = renderHook(({ v }) => useAutosave(v, save, 1000), { initialProps: { v: "a" } });
    rerender({ v: "b" });
    unmount();
    expect(save).toHaveBeenCalledWith("b");
  });
});
