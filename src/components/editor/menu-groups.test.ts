import { describe, expect, it } from "vitest";
import { groupItems } from "./menu-groups";

describe("groupItems", () => {
  it("keeps items of the same group together, in first-seen group order", () => {
    const items = [
      { title: "Heading", group: "Headings" },
      { title: "Image", group: "Media" },
      { title: "Table", group: "Advanced" },
      { title: "PDF", group: "Media" },
      { title: "Equation", group: "Math" },
    ];
    expect(groupItems(items).map((i) => i.title)).toEqual(["Heading", "Image", "PDF", "Table", "Equation"]);
  });
});
