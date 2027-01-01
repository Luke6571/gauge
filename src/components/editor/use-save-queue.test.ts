// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RETRY_MS, useSaveQueue, type SaveResult } from "./use-save-queue";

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

describe("trying a failed save again", () => {
  afterEach(() => vi.useRealTimers());
  const failed = async () => {
    vi.useFakeTimers();
    const { answers, send } = slow();
    const hook = renderHook(() => useSaveQueue<string>("", send));
    act(() => hook.result.current.edited("a"));
    await act(async () => hook.result.current.save("a"));
    await act(async () => answers[0].fail(new Error("offline")));
    return { answers, send, ...hook };
  };
  const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it("goes by itself, waiting longer each time, and says so until it is saved", async () => {
    const { answers, send, result } = await failed();
    await wait(RETRY_MS[0]);
    expect(send).toHaveBeenCalledTimes(2);
    expect(result.current.state).toBe("error");
    await act(async () => answers[1].ok("error"));
    await wait(RETRY_MS[0]);
    expect(send).toHaveBeenCalledTimes(2);
    await wait(RETRY_MS[1]);
    expect(send).toHaveBeenCalledTimes(3);
    await act(async () => answers[2].ok("saved"));
    expect(result.current.state).toBe("saved");
    await wait(600_000);
    expect(send).toHaveBeenCalledTimes(3);
  });
  it("goes at once when the connection is back, and only once", async () => {
    const { answers, send } = await failed();
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(send).toHaveBeenCalledTimes(2);
    await act(async () => answers[1].ok("saved"));
    await wait(600_000);
    expect(send).toHaveBeenCalledTimes(2);
  });
  it("never puts an older text back over a newer edit", async () => {
    const { answers, send, result } = await failed();
    act(() => result.current.edited("ab"));
    await wait(600_000);
    expect(send).toHaveBeenCalledTimes(1);
    await act(async () => result.current.save("ab"));
    await act(async () => answers[1].ok("saved"));
    await wait(600_000);
    expect(send.mock.calls.map(([v]) => v)).toEqual(["a", "ab"]);
    expect(result.current.state).toBe("saved");
  });
  it("drops a retry already waiting behind a newer save", async () => {
    const { answers, send, result } = await failed();
    act(() => result.current.edited("ab"));
    await act(async () => result.current.save("ab"));
    await wait(RETRY_MS[0]);
    await act(async () => answers[1].ok("saved"));
    await wait(600_000);
    expect(send.mock.calls.map(([v]) => v)).toEqual(["a", "ab"]);
  });
  it("stops when the note was changed somewhere else", async () => {
    const { answers, send, result } = await failed();
    await wait(RETRY_MS[0]);
    await act(async () => answers[1].ok("conflict"));
    expect(result.current.state).toBe("conflict");
    await wait(600_000);
    expect(send).toHaveBeenCalledTimes(2);
    // A later save that fails doesn't hide the conflict, or start trying again.
    act(() => result.current.edited("b"));
    await act(async () => result.current.save("b"));
    await act(async () => answers[2].ok("error"));
    await wait(600_000);
    expect(result.current.state).toBe("conflict");
    expect(send).toHaveBeenCalledTimes(3);
  });
  it("still goes after its note has left the screen", async () => {
    const { answers, send, unmount } = await failed();
    unmount();
    await wait(RETRY_MS[0]);
    expect(send).toHaveBeenCalledTimes(2);
    await act(async () => answers[1].ok("saved"));
  });
});
