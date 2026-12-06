import { describe, expect, it } from "vitest";
import { movesPending, startMove } from "./pending-moves";

describe("pending moves", () => {
  it("counts moves still saving, so ⌘Z can wait for the latest one", () => {
    const a = startMove();
    const b = startMove();
    expect(movesPending()).toBe(2);
    a();
    a(); // settling twice counts once
    expect(movesPending()).toBe(1);
    b();
    expect(movesPending()).toBe(0);
  });
});
