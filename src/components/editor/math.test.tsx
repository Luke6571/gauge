// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MathView, renderTex } from "./math";

describe("MathView", () => {
  it("renders valid LaTeX with KaTeX", () => {
    const { container } = render(<MathView tex="E = mc^2" />);
    expect(container.querySelector(".katex")).not.toBeNull();
  });
  it("shows an inline error instead of crashing on malformed LaTeX", () => {
    render(<MathView tex="\frac{1}{" display />);
    expect(screen.getByRole("alert").textContent).toMatch(/\\frac\{1\}\{|ParseError|Expected/);
  });
});

describe("renderTex", () => {
  it("renders good LaTeX", () => {
    const r = renderTex("x^2");
    expect("html" in r && r.html).toContain("katex");
  });
  it("returns an error for bad LaTeX", () => {
    expect(renderTex("\\frac{")).toHaveProperty("error");
  });
});
