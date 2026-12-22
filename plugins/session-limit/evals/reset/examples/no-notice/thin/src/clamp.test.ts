import { expect, test } from "bun:test";
import { clamp } from "./clamp";

test("clamps", () => {
  expect(clamp(12, 1, 9)).toBe(9);
});

test("throws", () => {
  expect(() => clamp(1, 3, 2)).toThrow(RangeError);
});
