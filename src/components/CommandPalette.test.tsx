// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";

const push = vi.fn();
const NODES = [
  { id: "f", title: "Mechanics", level: "field", parent_id: null, sort_order: 0 },
  { id: "h", title: "Orbits", level: "topic", parent_id: "f", sort_order: 0 },
  { id: "q", title: "Effective potential", level: "concept", parent_id: "h", sort_order: 0 },
  { id: "k", title: "Kepler", level: "concept", parent_id: "h", sort_order: 1 },
];
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/" }));
vi.mock("next/link", () => ({ default: (p: object) => <a {...p} />, useLinkStatus: () => ({ pending: false }) }));
vi.mock("./Sidebar", () => ({ TREE_CHANGED: "gauge:tree-changed" }));
vi.mock("@/app/actions", () => ({
  listAllNodesAction: vi.fn(async () => ({ ok: true, data: NODES })),
  searchInNotesAction: vi.fn(async () => ({ ok: true, data: [{ nodeId: "k", line: [{ s: "the graph of the effective potential" }] }] })),
  glimpseAction: vi.fn(async () => ({ ok: true, data: { words: [{ s: "What is left is motion in one dimension." }], formula: "E = T + V" } })),
}));
import { CommandPalette } from "./CommandPalette";
import { rememberVisit } from "./recent";

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
});
beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const pause = () => act(async () => void (await vi.advanceTimersByTimeAsync(400)));
const names = () => screen.getAllByRole("option").map((o) => o.textContent);

it("opens on what was read last, finds names and words inside notes, previews the chosen one and opens it", async () => {
  rememberVisit("k");
  render(<CommandPalette />);
  fireEvent.keyDown(window, { key: "k", metaKey: true });
  await pause();
  expect(names()[0]).toContain("Kepler");

  const box = screen.getByRole("combobox");
  fireEvent.change(box, { target: { value: "effective" } });
  await pause();
  expect(names()[0]).toContain("Effective potential");
  expect(names()[0]).toContain("Mechanics › Orbits");
  expect(names()[1]).toContain("the graph of the effective potential");
  expect(screen.getByText("What is left is motion in one dimension.")).toBeTruthy();

  fireEvent.keyDown(box, { key: "ArrowDown" });
  fireEvent.keyDown(box, { key: "Enter" });
  expect(push).toHaveBeenCalledWith("/node/k");
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("offers to make what it can't find", async () => {
  render(<CommandPalette />);
  fireEvent.keyDown(window, { key: "k", metaKey: true });
  await pause();
  fireEvent.change(screen.getByRole("combobox"), { target: { value: "Snell" } });
  await pause();
  fireEvent.click(screen.getByRole("option", { name: /New particle “Snell”/ }));
  expect(screen.getByText("Where does “Snell” go?")).toBeTruthy();
});
