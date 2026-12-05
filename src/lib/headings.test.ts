import { describe, expect, it } from "vitest";
import { headingsOf } from "./headings";

const h = (id: string, level: number, text: string) => ({ id, type: "heading", props: { level }, content: [{ type: "text", text, styles: {} }], children: [] });
const p = (id: string) => ({ id, type: "paragraph", props: {}, content: [], children: [] });
const tab = (id: string, children: unknown[]) => ({ id, type: "tab", props: { title: id }, children });
const tabs = (id: string, children: unknown[]) => ({ id, type: "tabs", props: {}, children });

describe("headingsOf", () => {
  it("lists headings in order with levels", () => {
    const nl = { type: "nodeLink", props: { targetId: "x" }, content: [{ type: "text", text: "Kernels" }] };
    const doc = [h("a", 1, "Rings"), p("p"), { ...h("b", 2, ""), content: [{ type: "text", text: "Ideals and " }, nl] }, h("c", 3, "Quotients")];
    expect(headingsOf(doc, () => 0)).toEqual([
      { id: "a", text: "Rings", level: 1 },
      { id: "b", text: "Ideals and Kernels", level: 2 },
      { id: "c", text: "Quotients", level: 3 },
    ]);
  });
  it("skips headings in closed tabs and includes those in the open tab", () => {
    const doc = [h("top", 1, "Top"), tabs("T", [tab("t1", [h("in1", 2, "First")]), tab("t2", [h("in2", 2, "Second")])])];
    expect(headingsOf(doc, () => 1).map((x) => x.id)).toEqual(["top", "in2"]);
    expect(headingsOf(doc, () => 0).map((x) => x.id)).toEqual(["top", "in1"]);
  });
  it("skips empty headings", () => {
    expect(headingsOf([h("a", 1, "  ")], () => 0)).toEqual([]);
  });
});
