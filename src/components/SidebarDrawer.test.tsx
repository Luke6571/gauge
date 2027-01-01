// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SidebarDrawer } from "./SidebarDrawer";

const toggle = () => screen.getByRole("button", { name: "Particles" });
const open = () => toggle().getAttribute("aria-expanded") === "true";
const escape = () => fireEvent.keyDown(document.activeElement!, { key: "Escape" });
afterEach(cleanup);

describe("the particles drawer on a phone", () => {
  it("closes with Escape and gives the focus back", () => {
    render(<SidebarDrawer sidebar={<a href="#x">A</a>}>note</SidebarDrawer>);
    fireEvent.click(toggle());
    escape();
    expect(open()).toBe(false);
    expect(document.activeElement).toBe(toggle());
  });
  it("leaves Escape to a name being typed, and to an open menu", () => {
    render(<SidebarDrawer sidebar={<><input aria-label="Name" /><div role="menu" className="gauge-pop"><button>Item</button></div></>}>note</SidebarDrawer>);
    fireEvent.click(toggle());
    screen.getByLabelText("Name").focus();
    escape();
    screen.getByRole("button", { name: "Item" }).focus();
    escape();
    expect(open()).toBe(true);
  });
});
