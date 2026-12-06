// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Activity, createElement } from "react";
import { render, renderHook } from "@testing-library/react";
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
  it("saves a change once when the page is hidden, and not again when it is shown (Next keeps recent pages alive)", () => {
    const save = vi.fn();
    const Page = ({ v }: { v: string }) => (useAutosave(v, save, 1000), null);
    // eslint-disable-next-line react/no-children-prop -- Activity's types want children in the props
    const at = (mode: "visible" | "hidden", v: string) => createElement(Activity, { mode, children: createElement(Page, { v }) });
    const { rerender } = render(at("visible", "a"));
    rerender(at("hidden", "a"));
    rerender(at("visible", "a"));
    vi.advanceTimersByTime(5000);
    expect(save).not.toHaveBeenCalled();

    rerender(at("visible", "b"));
    rerender(at("hidden", "b"));
    expect(save).toHaveBeenCalledTimes(1);
    rerender(at("visible", "b"));
    vi.advanceTimersByTime(5000);
    rerender(at("hidden", "b"));
    expect(save).toHaveBeenCalledTimes(1);
  });
});
