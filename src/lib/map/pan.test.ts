import { expect, it } from "vitest";
import { arrowDirection, isArrow } from "./pan";

it("turns held arrow keys into a direction", () => {
  expect(arrowDirection(["ArrowLeft"])).toEqual([-1, 0]);
  expect(arrowDirection(["ArrowLeft", "ArrowRight"])).toEqual([0, 0]);
  const [x, y] = arrowDirection(["ArrowRight", "ArrowDown"]);
  expect(x).toBeCloseTo(Math.SQRT1_2);
  expect(y).toBeCloseTo(Math.SQRT1_2);
  expect(isArrow("ArrowUp")).toBe(true);
  expect(isArrow("a")).toBe(false);
});
