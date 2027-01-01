// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ makeKeyAction: vi.fn(), deleteKeyAction: vi.fn(), inviteAction: vi.fn(), removeAction: vi.fn() }));
vi.mock("@/app/settings/actions", () => h);
import { ClaudeKey } from "./ClaudeKey";
import { PeopleList } from "./PeopleList";

const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
beforeEach(() => {
  h.makeKeyAction.mockReset().mockResolvedValue({ ok: true, data: "k" });
  h.removeAction.mockReset().mockResolvedValue({ ok: true });
});
afterEach(cleanup);

describe("what can't be taken back is asked about first", () => {
  it("makes a first key at once, then asks before replacing it", async () => {
    render(<ClaudeKey madeAt={null} />);
    await press("Make a key");
    expect(h.makeKeyAction).toHaveBeenCalledTimes(1);
    await press("Replace");
    await press("Replace"); // a double click only opens and closes the question
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await press("Replace");
    await press("Keep it");
    expect(h.makeKeyAction).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Replace" }));
    await press("Replace");
    await press("Replace key");
    expect(h.makeKeyAction).toHaveBeenCalledTimes(2);
  });
  it("asks before removing a person", async () => {
    render(<PeopleList people={[{ id: "p", email: "a@example.com", isAdmin: false, joined: true }]} />);
    await press("Remove a@example.com");
    await press("Remove a@example.com");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await press("Remove a@example.com");
    expect(h.removeAction).not.toHaveBeenCalled();
    await press("Remove person");
    expect(h.removeAction.mock.calls).toEqual([["p"]]);
  });
});
