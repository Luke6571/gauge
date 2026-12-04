// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MathView } from "./math";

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
