import { describe, expect, it } from "vitest";
import { makeObjectKey } from "./keys";

const owner = "6f1c1d2e-3b4a-4c5d-8e9f-0a1b2c3d4e5f";

describe("makeObjectKey", () => {
  it("uses owner/uuid plus the lowercased extension", () => {
    expect(makeObjectKey(owner, "Lecture 3 – Stars.PDF")).toMatch(new RegExp(`^${owner}/[0-9a-f-]{36}\\.pdf$`));
  });
  it("cannot escape the owner prefix with ../", () => {
    const key = makeObjectKey(owner, "../../etc/passwd");
    expect(key).not.toContain("..");
    expect(key.split("/")).toHaveLength(2);
  });
  it("omits the extension when there is none", () => {
    expect(makeObjectKey(owner, "noext")).toMatch(new RegExp(`^${owner}/[0-9a-f-]{36}$`));
  });
  it("drops odd extension characters and caps length", () => {
    expect(makeObjectKey(owner, "x.p$d<f")).toMatch(/\.pdf$/);
    expect(makeObjectKey(owner, "x.abcdefghijklmnop").split(".").pop()!.length).toBeLessThanOrEqual(10);
  });
});
