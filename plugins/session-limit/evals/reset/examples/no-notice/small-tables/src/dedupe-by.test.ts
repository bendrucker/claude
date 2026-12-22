import { expect, test } from "bun:test";
import { dedupeBy } from "./dedupe-by";

test.each([
  [[1, 1, 2, 2], [1, 2]], // keeps the first, drops the rest, in order
  [[], []],
])("dedupes %p", (items, expected) => {
  expect(dedupeBy(items, (n) => n)).toEqual(expected);
});
