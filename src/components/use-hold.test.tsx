// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode, useRef, useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PopItem, PopMenu } from "./PopMenu";
import { useHold } from "./use-hold";

function Held({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useHold(box);
  return (
    <div ref={box}>
      <button autoFocus onClick={onClose}>First</button>
      <input type="radio" name="r" aria-label="Chosen" defaultChecked />
      <input type="radio" name="r" aria-label="Other" />
      <button disabled>Off</button>
    </div>
  );
}
function Opener({ also }: { also?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      {open ? <Held onClose={() => setOpen(false)} /> : also && <input aria-label="Elsewhere" autoFocus />}
    </>
  );
}
function Menu() {
  const [show, setShow] = useState<"menu" | "box" | null>(null);
  return (
    <>
      <button onClick={() => setShow("menu")}>More</button>
      {show === "menu" && <PopMenu anchor={new DOMRect()} onClose={() => setShow(null)}><PopItem label="Delete" onPick={() => setShow("box")} /></PopMenu>}
      {show === "box" && <Held onClose={() => setShow(null)} />}
    </>
  );
}
const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => {
  button(name).focus();
  fireEvent.click(button(name));
};
const focused = (el: HTMLElement) => waitFor(() => expect(document.activeElement).toBe(el));
afterEach(cleanup);

describe("a held box", () => {
  it("goes round with Tab, both ways, stopping only at the chosen radio button", () => {
    render(<Opener />);
    press("Open");
    const first = button("First"), chosen = screen.getByLabelText("Chosen");
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(chosen);
    fireEvent.keyDown(chosen, { key: "Tab" });
    expect(document.activeElement).toBe(first);
  });
  it("leaves Tab alone in the middle, and brings back a focus that is outside", () => {
    render(<Opener />);
    press("Open");
    expect(fireEvent.keyDown(button("First"), { key: "Tab" })).toBe(true);
    button("Open").focus();
    expect(fireEvent.keyDown(button("Open"), { key: "Tab" })).toBe(false);
    expect(document.activeElement).toBe(button("First"));
  });
  it("gives the focus back when it closes, and keeps its own while React checks its effects", async () => {
    render(<StrictMode><Opener /></StrictMode>);
    press("Open");
    await new Promise((r) => setTimeout(r, 5));
    expect(document.activeElement).toBe(button("First"));
    fireEvent.click(button("First"));
    await focused(button("Open"));
  });
  it("doesn't take the focus from what has it by then", async () => {
    render(<Opener also />);
    press("Open");
    fireEvent.click(button("First"));
    await new Promise((r) => setTimeout(r, 5));
    expect(document.activeElement).toBe(screen.getByLabelText("Elsewhere"));
  });
  it("gives it back past the menu that opened it", async () => {
    vi.stubGlobal("DOMRect", class { left = 0; bottom = 0; });
    render(<Menu />);
    press("More");
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    fireEvent.click(button("First"));
    await focused(button("More"));
    press("More");
    fireEvent.keyDown(window, { key: "Escape" });
    await focused(button("More"));
    vi.unstubAllGlobals();
  });
});
