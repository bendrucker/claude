import { expect, test } from "bun:test";
import { chunk } from "./chunk";

test.each([
  [[1, 2, 3, 4, 5], 2, [[1, 2], [3, 4], [5]]],
])("chunks %p by %p", (items, size, expected) => {
  expect(chunk(items, size)).toEqual(expected);
});
