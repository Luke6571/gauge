import { describe, expect, it, vi } from "vitest";
import { linkMenuItems } from "./link-menu";

const page = { nodeId: "T", nodeTitle: "Quantum Tunneling", level: "concept" as const, blockId: "", heading: "" };
const section = { ...page, blockId: "h1", heading: "In stellar cores" };

describe("linkMenuItems", () => {
  it("titles pages and sections", () => {
    expect(linkMenuItems([page, section], vi.fn()).map((i) => i.title)).toEqual(["Quantum Tunneling", "Quantum Tunneling › In stellar cores"]);
  });
  it("inserts the chosen target", () => {
    const insert = vi.fn();
    linkMenuItems([section], insert)[0].onItemClick();
    expect(insert).toHaveBeenCalledWith(section);
  });
});
