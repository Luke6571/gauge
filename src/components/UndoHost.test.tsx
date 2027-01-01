// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UndoRecord } from "@/lib/undo";

const h = vi.hoisted(() => ({ undo: vi.fn(), refresh: vi.fn(), pending: 0 }));
vi.mock("@/app/actions", () => ({ undoAction: h.undo }));
vi.mock("next/navigation", () => ({ useRouter: () => h }));
vi.mock("@/lib/pending-moves", () => ({ movesPending: () => h.pending }));
vi.mock("./Sidebar", () => ({ TREE_CHANGED: "tree" }));
import { pushUndo, UndoHost } from "./UndoHost";

const move = (label: string) => ({ label, rows: [{ id: label }] }) as unknown as UndoRecord;
const push = (label: string) => act(() => pushUndo(move(label)));
const button = () => screen.queryByRole("button", { name: "Undo" });
const click = (el = button()!) => act(async () => void fireEvent.click(el));
const key = () => act(async () => void fireEvent.keyDown(window, { key: "z", metaKey: true }));
const said = () => screen.getByRole("status").textContent;

beforeEach(() => {
  h.undo.mockReset().mockResolvedValue({ ok: true });
  h.pending = 0;
  render(<UndoHost />);
});
afterEach(cleanup);

describe("Undo in the note about a move", () => {
  it.each([["clicked", () => click()], ["pressed", key]])("puts the latest move back once when %s", async (_, undo) => {
    push("Moved A");
    push("Moved B");
    await undo();
    expect(h.undo.mock.calls).toEqual([[move("Moved B")]]);
    expect(said()).toBe("Undone");
    expect(button()).toBeNull();
  });
  it("undoes once however often it is asked while under way", async () => {
    let finish = (_: { ok: boolean }) => {};
    h.undo.mockReturnValue(new Promise((r) => (finish = r)));
    push("Moved A");
    push("Moved B");
    const was = button()!;
    await act(async () => {
      fireEvent.click(was);
      fireEvent.click(was);
    });
    await key();
    expect(h.undo).toHaveBeenCalledTimes(1);
    expect(button()).toBeNull();
    await act(async () => finish({ ok: true }));
    expect(h.undo).toHaveBeenCalledTimes(1);
    expect(said()).toBe("Undone");
  });
  it("keeps the offer while a move is still being saved, or when Gauge can't be reached", async () => {
    push("Moved A");
    h.pending = 1;
    await click();
    expect(h.undo).not.toHaveBeenCalled();
    h.pending = 0;
    h.undo.mockRejectedValueOnce(new Error("offline"));
    await click();
    expect(said()).toContain("Couldn’t reach Gauge");
    await click();
    expect(h.undo).toHaveBeenCalledTimes(2);
    expect(said()).toBe("Undone");
  });
});
