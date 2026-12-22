import { expect, test } from "bun:test";
import { clamp } from "./clamp";

test.each([
  { value: 12, min: 1, max: 9, expected: 9 },
  { value: 0, min: 1, max: 9, expected: 1 },
])("clamps $value", ({ value, min, max, expected }) => {
  expect(clamp(value, min, max)).toBe(expected);
});
