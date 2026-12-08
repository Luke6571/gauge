// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

let finish: (r?: unknown) => void = () => {};
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions", () => {
  const slow = () => new Promise((r) => (finish = (res = { ok: true, data: undefined }) => r(res)));
  return { acceptLinkAction: vi.fn(slow), acceptPageAction: vi.fn(slow), rejectLinkAction: vi.fn(slow), rejectPageAction: vi.fn(slow) };
});
import { acceptLinkAction, acceptPageAction } from "@/app/actions";
import { ReviewQueue, type ReviewItem } from "./ReviewQueue";

const grey = { dark: "#888888", light: "#888888" };
const item = (id: string, more: Partial<ReviewItem> = {}): ReviewItem => ({
  kind: "link", id, from: "In A, you wrote", fromId: "a", before: "", phrase: `words ${id}`, after: "", to: "Claude would link it to", target: `Target ${id}`, why: "", colours: [grey, grey], canAccept: true, name: `A to ${id}`, ...more,
});

beforeAll(() => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  Object.defineProperty(document, "fonts", { value: { ready: Promise.resolve() }, configurable: true });
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
const button = (name: string) => screen.getByRole("button", { name });

describe("Review", () => {
  it("goes on to the next suggestion, then says nothing is waiting", async () => {
    render(<ReviewQueue items={[item("1"), item("2")]} />);
    expect(screen.getByRole("heading").textContent).toBe("Target 1");
    fireEvent.click(button("Accept"));
    await act(async () => (finish(), await new Promise((r) => setTimeout(r, 5))));
    expect(acceptLinkAction).toHaveBeenCalledWith("1");
    expect(screen.getByRole("heading").textContent).toBe("Target 2");
    fireEvent.click(button("Reject"));
    await act(async () => (finish(), await new Promise((r) => setTimeout(r, 5))));
    expect(screen.getByText("Nothing waiting.")).toBeTruthy();
  });

  it("locks everything while one is being saved, so two saves of one page can't race", async () => {
    render(<ReviewQueue items={[item("1"), item("2")]} />);
    fireEvent.click(button("Accept"));
    for (const name of ["Accept", "Reject", "Accept all", "A to 2"]) expect(button(name)).toHaveProperty("disabled", true);
    await act(async () => (finish(), await new Promise((r) => setTimeout(r, 5))));
    expect(button("Accept")).toHaveProperty("disabled", false);
  });

  it("stays on a suggestion that couldn't be saved, and says why", async () => {
    render(<ReviewQueue items={[item("1"), item("2")]} />);
    fireEvent.click(button("Accept"));
    await act(async () => (finish({ ok: false, error: "No such page" }), await new Promise((r) => setTimeout(r, 5))));
    expect(screen.getByRole("alert").textContent).toBe("No such page");
    expect(screen.getByRole("heading").textContent).toBe("Target 1");
  });

  it("can only reject a suggestion whose words have gone, and Accept all skips it and makes new pages first", async () => {
    render(<ReviewQueue items={[item("gone", { canAccept: false }), item("link"), item("page", { kind: "page" })]} />);
    expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
    expect(screen.getByText("These words are no longer in the particle.")).toBeTruthy();
    fireEvent.click(button("Accept all"));
    expect(acceptPageAction).toHaveBeenCalledWith("page");
    await act(async () => (finish(), await new Promise((r) => setTimeout(r, 5))));
    expect(vi.mocked(acceptLinkAction).mock.calls).toEqual([["link"]]);
    await act(async () => finish());
  });
});
