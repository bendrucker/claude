import { expect, test } from "bun:test";
import { slugify } from "./slugify";

test.each([
  ["a, b, c, d", "a-b-c-d"],
])("slugifies %s", (input, expected) => {
  expect(slugify(input)).toBe(expected);
});
