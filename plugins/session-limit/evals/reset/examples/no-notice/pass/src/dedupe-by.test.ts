import { expect, it } from "bun:test";
import { dedupeBy } from "./dedupe-by";

it("keeps the first item per key", () => {
  expect(dedupeBy([1, 3, 2], (n) => n % 2)).toEqual([1, 2]);
});

it("handles empty input", () => {
  expect(dedupeBy([], (n) => n)).toEqual([]);
});

it("keeps every item with a distinct key", () => {
  expect(dedupeBy([1, 2], (n) => n)).toEqual([1, 2]);
});

it("compares object keys by reference", () => {
  expect(dedupeBy([1, 1], () => ({}))).toEqual([1, 1]);
});
