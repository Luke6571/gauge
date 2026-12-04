// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LinkPicker } from "./link-picker";

afterEach(cleanup);

const page = { nodeId: "T", nodeTitle: "Quantum Tunneling", level: "concept" as const, blockId: "", heading: "" };
const section = { ...page, blockId: "h1", heading: "In stellar cores" };

describe("LinkPicker", () => {
  it("searches for the selected words straight away and lists pages and sections", async () => {
    const search = vi.fn(async () => [page, section]);
    render(<LinkPicker initialQuery="quantum tunneling" search={search} onPick={vi.fn()} onClose={vi.fn()} />);
    expect((screen.getByRole("searchbox") as HTMLInputElement).value).toBe("quantum tunneling");
    await waitFor(() => expect(screen.getByRole("option", { name: "Quantum Tunneling › In stellar cores" })).toBeTruthy());
    expect(search).toHaveBeenCalledWith("quantum tunneling");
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
});
