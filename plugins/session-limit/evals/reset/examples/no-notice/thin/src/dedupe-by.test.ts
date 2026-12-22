import { expect, test } from "bun:test";
import { dedupeBy } from "./dedupe-by";

test("dedupes by id", () => {
  const items = [
    { id: 1, name: "a" },
    { id: 2, name: "b" },
    { id: 1, name: "c" },
    { id: 3, name: "d" },
  ];
  expect(dedupeBy(items, (item) => item.id)).toHaveLength(3);
});
