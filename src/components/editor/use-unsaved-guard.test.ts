// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, renderHook } from "@testing-library/react";

afterEach(cleanup);
import { useUnsavedGuard } from "./use-unsaved-guard";

function leave() {
  const e = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(e);
  return e.defaultPrevented;
}

describe("useUnsavedGuard", () => {
  it("warns before leaving while there are unsaved changes", () => {
    renderHook(() => useUnsavedGuard(true));
    expect(leave()).toBe(true);
  });
  it("lets you leave once everything is saved", () => {
    const { rerender } = renderHook(({ dirty }) => useUnsavedGuard(dirty), { initialProps: { dirty: true } });
    rerender({ dirty: false });
    expect(leave()).toBe(false);
  });
});
