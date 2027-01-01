// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { InteractPicker, type Here } from "./link-picker";

afterEach(cleanup);

const page = { nodeId: "T", nodeTitle: "Quantum Tunneling", level: "concept" as const, blockId: "", heading: "" };
const section = { ...page, blockId: "h1", heading: "In stellar cores" };
const here: Here = { id: "Q", kind: "quark", fieldId: "F", hadronId: "H", neutrinoParentId: "Q" };
const hadrons = [{ id: "H2", title: "Spectral theory", field: "Maths" }, { id: "H", title: "Spin", field: "Physics" }];
const LinkPicker = (p: Omit<Parameters<typeof InteractPicker>[0], "here" | "create" | "searchHadrons"> & Partial<Parameters<typeof InteractPicker>[0]>) => (
  <InteractPicker here={here} create={vi.fn()} searchHadrons={async () => hadrons} {...p} />
);

describe("LinkPicker", () => {
  it("searches for the selected words straight away and lists pages and sections", async () => {
    const search = vi.fn(async () => [page, section]);
    render(<LinkPicker initialQuery="quantum tunneling" search={search} onPick={vi.fn()} onClose={vi.fn()} />);
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("quantum tunneling");
    await waitFor(() => expect(screen.getByRole("option", { name: "Quantum Tunneling › In stellar cores" })).toBeTruthy());
    expect(search).toHaveBeenCalledWith("quantum tunneling");
  });

  it("the arrows move the lit result round the list, and Enter takes it", async () => {
    const onPick = vi.fn();
    render(<LinkPicker initialQuery="tunnel" search={async () => [page, section]} onPick={onPick} onClose={vi.fn()} />);
    const box = screen.getByRole("searchbox");
    await screen.findByRole("option", { name: "Quantum Tunneling" });
    const lit = () => screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected"));
    expect(lit()).toEqual(["true", "false"]);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(lit()).toEqual(["false", "true"]);
    expect(box.getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { selected: true }).id);
    fireEvent.keyDown(box, { key: "ArrowDown" });
    expect(lit()).toEqual(["true", "false"]);
    fireEvent.keyDown(box, { key: "ArrowUp" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onPick).toHaveBeenCalledWith(section);
  });

  it("new results start from the first again", async () => {
    const onPick = vi.fn();
    const other = { ...page, nodeId: "U", nodeTitle: "Tunnel diode" };
    render(<LinkPicker initialQuery="tunnel" search={async (q) => (q === "diode" ? [other, page] : [page, section])} onPick={onPick} onClose={vi.fn()} />);
    const box = screen.getByRole("searchbox");
    await screen.findByRole("option", { name: "Quantum Tunneling" });
    fireEvent.keyDown(box, { key: "ArrowDown" });
    fireEvent.change(box, { target: { value: "diode" } });
    await screen.findByRole("option", { name: "Tunnel diode" });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onPick).toHaveBeenCalledWith(other);
  });

  it("links to the clicked result", async () => {
    const onPick = vi.fn();
    render(<LinkPicker initialQuery="tunnel" search={async () => [page, section]} onPick={onPick} onClose={vi.fn()} />);
    fireEvent.mouseDown(await screen.findByRole("option", { name: "Quantum Tunneling › In stellar cores" }));
    expect(onPick).toHaveBeenCalledWith(section);
  });

  it("Enter picks the first result; Escape closes", async () => {
    const onPick = vi.fn();
    const onClose = vi.fn();
    render(<LinkPicker initialQuery="tunnel" search={async () => [page]} onPick={onPick} onClose={onClose} />);
    await screen.findByRole("option", { name: "Quantum Tunneling" });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    expect(onPick).toHaveBeenCalledWith(page);
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("says so when nothing matches", async () => {
    render(<LinkPicker initialQuery="zzz" search={async () => []} onPick={vi.fn()} onClose={vi.fn()} />);
    expect(await screen.findByText("No matching particles")).toBeTruthy();
  });

  it("offers to create the particle when no name matches exactly", async () => {
    render(<LinkPicker initialQuery="2x2 determinant" search={async () => [page]} onPick={vi.fn()} onClose={vi.fn()} />);
    const group = await screen.findByRole("group", { name: "Create “2x2 determinant”" });
    expect(["Neutrino", "Lepton", "Quark…"].every((n) => group.querySelector(`[aria-label="${n}"]`))).toBe(true);
  });

  it("offers nothing to create when a particle already has that name", async () => {
    render(<LinkPicker initialQuery="quantum TUNNELING" search={async () => [page]} onPick={vi.fn()} onClose={vi.fn()} />);
    await screen.findByRole("option", { name: "Quantum Tunneling" });
    expect(screen.queryByRole("group", { name: /Create/ })).toBeNull();
  });

  it("creates a neutrino and links the words to it", async () => {
    const made = { ...page, nodeId: "N", nodeTitle: "2x2 determinant", level: "detail" as const };
    const create = vi.fn(async () => made);
    const onPick = vi.fn();
    render(<LinkPicker initialQuery="2x2 determinant" search={async () => []} create={create} onPick={onPick} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Neutrino" }));
    await waitFor(() => expect(onPick).toHaveBeenCalledWith(made));
    expect(create).toHaveBeenCalledWith({ kind: "neutrino", name: "2x2 determinant" });
  });

  it("for a quark, asks which hadron: its own first, or a new one", async () => {
    const create = vi.fn(async () => page);
    render(<LinkPicker initialQuery="Trace" search={async () => []} create={create} onPick={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Quark…" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.getAttribute("aria-label"))).toEqual(["Spin", "Spectral theory"]);
    fireEvent.change(screen.getByRole("searchbox", { name: "Which hadron?" }), { target: { value: "spin" } });
    // Each hadron says which field it is in, and a same-name hadron can still be made on purpose.
    expect((await screen.findByRole("option", { name: "Spin" })).textContent).toContain("Physics");
    expect(screen.getByRole("option", { name: "Spectral theory" }).textContent).toContain("Maths");
    expect(screen.getByRole("button", { name: "New hadron “spin”" }).textContent).toContain("in this field");
    fireEvent.change(screen.getByRole("searchbox", { name: "Which hadron?" }), { target: { value: "Traces" } });
    fireEvent.click(await screen.findByRole("button", { name: "New hadron “Traces”" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ kind: "quark", name: "Trace", hadron: { newTitle: "Traces" } }));
  });

  it("chooses the hadron with the keys too; Escape goes back", async () => {
    const create = vi.fn(async () => page);
    const onClose = vi.fn();
    render(<LinkPicker initialQuery="Trace" search={async () => []} create={create} onPick={vi.fn()} onClose={onClose} />);
    fireEvent.click(await screen.findByRole("button", { name: "Quark…" }));
    await screen.findByRole("option", { name: "Spin" });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Quark…" }));
    await screen.findByRole("option", { name: "Spin" });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("searchbox"), { key: "Enter" });
    await waitFor(() => expect(create).toHaveBeenCalledWith({ kind: "quark", name: "Trace", hadron: { id: "H2" } }));
  });

  it("puts a quark in a chosen hadron", async () => {
    const create = vi.fn(async () => page);
    render(<LinkPicker initialQuery="Trace" search={async () => []} create={create} onPick={vi.fn()} onClose={vi.fn()} />);
    fireEvent.click(await screen.findByRole("button", { name: "Quark…" }));
    fireEvent.mouseDown(await screen.findByRole("option", { name: "Spectral theory" }));
    await waitFor(() => expect(create).toHaveBeenCalledWith({ kind: "quark", name: "Trace", hadron: { id: "H2" } }));
  });
});
