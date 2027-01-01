// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { linkHref, NodeLinkView } from "./node-link";

afterEach(cleanup);

describe("linkHref", () => {
  it("links to the page", () => expect(linkHref("abc", "")).toBe("/node/abc"));
  it("links to a section of the page", () => expect(linkHref("abc", "h1")).toBe("/node/abc#h1"));
});

describe("NodeLinkView", () => {
  it("renders a highlighted link to the target section", () => {
    render(<NodeLinkView targetId="abc" targetBlockId="h1" text="quantum tunneling" missing={false} />);
    const a = screen.getByRole("link", { name: "quantum tunneling" });
    expect(a.getAttribute("href")).toBe("/node/abc#h1");
    expect(a.className).toContain("gauge-link");
  });
  it("a click goes there; ⌘-click opens it in a tab of its own", () => {
    const onNavigate = vi.fn();
    const onPeek = vi.fn();
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const { rerender } = render(<NodeLinkView targetId="abc" targetBlockId="" text="spin" missing={false} onNavigate={onNavigate} />);
    fireEvent.click(screen.getByRole("link"), { metaKey: true });
    expect(onNavigate).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith("/node/abc", "_blank", "noopener");
    fireEvent.click(screen.getByRole("link"));
    expect(onNavigate).toHaveBeenCalledWith("/node/abc");
    rerender(<NodeLinkView targetId="abc" targetBlockId="" text="spin" missing={false} onPeek={onPeek} />);
    fireEvent.click(screen.getByRole("link"), { ctrlKey: true });
    expect(onPeek).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(2);
    open.mockRestore();
  });
  it("shows a deleted target as a struck-through span, not a link", () => {
    render(<NodeLinkView targetId="gone" targetBlockId="" text="old idea" missing />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByTitle("Particle was deleted").textContent).toBe("old idea");
  });
});

describe("hover card", () => {
  const card = { title: "Eigenvalues", symbol: null, kind: "quark" as const, path: ["Algebra", "Matrices"] };
  it("shows where the particle lives after a short pause, and goes on leave", () => {
    vi.useFakeTimers();
    render(<NodeLinkView targetId="q" targetBlockId="" text="eigen" missing={false} card={card} />);
    const a = screen.getByRole("link", { name: "eigen" });
    fireEvent.mouseEnter(a);
    expect(screen.queryByRole("tooltip")).toBeNull();
    act(() => vi.advanceTimersByTime(350));
    expect(screen.getByRole("tooltip").textContent).toContain("Algebra › Matrices");
    expect(screen.getByRole("tooltip").textContent).toContain("Eigenvalues");
    expect(screen.getByRole("tooltip").textContent).toContain("Quark");
    fireEvent.mouseLeave(a);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.queryByRole("tooltip")).toBeNull();
    vi.useRealTimers();
  });
  it("is not shown for a deleted target", () => {
    vi.useFakeTimers();
    render(<NodeLinkView targetId="q" targetBlockId="" text="gone" missing card={card} />);
    fireEvent.mouseEnter(screen.getByTitle("Particle was deleted"));
    act(() => vi.advanceTimersByTime(350));
    expect(screen.queryByRole("tooltip")).toBeNull();
    vi.useRealTimers();
  });
});
