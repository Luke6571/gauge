// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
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
  it("shows a deleted target as a struck-through span, not a link", () => {
    render(<NodeLinkView targetId="gone" targetBlockId="" text="old idea" missing />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getByTitle("Particle was deleted").textContent).toBe("old idea");
  });
});
