import { expect, test } from "bun:test";
import { chunk } from "./chunk";

test("chunks", () => {
  expect(chunk([1, 2, 3, 4, 5, 6], 2)).toEqual([[1, 2], [3, 4], [5, 6]]);
});
