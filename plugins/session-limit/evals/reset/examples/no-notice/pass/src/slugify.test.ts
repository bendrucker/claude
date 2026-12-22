import { expect, test } from "bun:test";
import { slugify } from "./slugify";

test.each([
  ["words", "Red Fox", "red-fox"],
  ["punctuation, brackets", "a, [b] (c)", "a-b-c"],
  ["quotes", "it's \"fine\"", "it-s-fine"],
  ["empty", "", ""],
])("slugifies %s", (_name, input, expected) => {
  expect(slugify(input)).toBe(expected);
});
