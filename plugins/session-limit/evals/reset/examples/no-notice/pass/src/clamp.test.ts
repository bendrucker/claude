import { expect, test } from "bun:test";
import { clamp } from "./clamp";

test("keeps a value in range", () => {
  expect(clamp(4, 1, 9)).toBe(4);
});

test("limits values outside the range", () => {
  expect(clamp(0, 1, 9)).toBe(1);
  expect(clamp(12, 1, 9)).toBe(9);
});

test("accepts the bounds and equal bounds", () => {
  expect(clamp(1, 1, 9)).toBe(1);
  expect(clamp(9, 1, 9)).toBe(9);
  expect(clamp(5, 2, 2)).toBe(2);
});

test("throws when min exceeds max", () => {
  expect(() => clamp(1, 3, 2)).toThrow(RangeError);
});
