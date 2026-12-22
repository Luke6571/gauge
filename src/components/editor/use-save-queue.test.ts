// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useSaveQueue, type SaveResult } from "./use-save-queue";

/** A save that answers only when told to. */
function slow() {
  const answers: { ok: (r: SaveResult) => void; fail: (e: Error) => void }[] = [];
  const send = vi.fn((v: string) => (void v, new Promise<SaveResult>((ok, fail) => answers.push({ ok, fail }))));
  return { answers, send };
}

describe("useSaveQueue", () => {
  it("is saved once the latest edit is", async () => {
    const { answers, send } = slow();
    const { result } = renderHook(() => useSaveQueue<string>("", send));
    act(() => result.current.edited("a"));
    expect(result.current.state).toBe("unsaved");
    await act(async () => result.current.save("a"));
    expect(result.current.state).toBe("saving");
    await act(async () => answers[0].ok("saved"));
    expect(result.current.state).toBe("saved");
  });
  it("stays unsaved when an edit came in while an earlier one was being saved", async () => {
    const { answers, send } = slow();
    const { result } = renderHook(() => useSaveQueue<string>("", send));
    act(() => result.current.edited("a"));
    await act(async () => result.current.save("a"));
    act(() => result.current.edited("ab"));
    await act(async () => answers[0].ok("saved"));
    expect(result.current.state).toBe("unsaved");
    await act(async () => result.current.save("ab"));
    await act(async () => answers[1].ok("saved"));
    expect(result.current.state).toBe("saved");
  });
  it("a save that breaks off is an error, and the next one still goes out", async () => {
    const { answers, send } = slow();
    const { result } = renderHook(() => useSaveQueue<string>("", send));
    act(() => result.current.edited("a"));
    await act(async () => result.current.save("a"));
    await act(async () => answers[0].fail(new Error("offline")));
    expect(result.current.state).toBe("error");
    act(() => result.current.edited("ab"));
    await act(async () => result.current.save("ab"));
    expect(send).toHaveBeenCalledTimes(2);
    await act(async () => answers[1].ok("saved"));
    expect(result.current.state).toBe("saved");
  });
  it("a page changed elsewhere stays in conflict, whatever is typed", async () => {
    const { answers, send } = slow();
    const { result } = renderHook(() => useSaveQueue<string>("", send));
    act(() => result.current.edited("a"));
    await act(async () => result.current.save("a"));
    await act(async () => answers[0].ok("conflict"));
    act(() => result.current.edited("ab"));
    expect(result.current.state).toBe("conflict");
  });
});
