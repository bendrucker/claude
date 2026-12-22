import { expect, test } from "bun:test";
import { chunk } from "./chunk";

test.each<[number[], number, number[][]]>([
  // it's the even split, then the remainder
  [[1, 2, 3, 4], 2, [[1, 2], [3, 4]]],
  [[1, 2, 3], 2, [[1, 2], [3]]],
])("chunks %p by %p", (items, size, expected) => {
  expect(chunk(items, size)).toEqual(expected);
});

test.each([0, -2])("throws for size %p", (size) => {
  expect(() => chunk([1], size)).toThrow(RangeError);
});
