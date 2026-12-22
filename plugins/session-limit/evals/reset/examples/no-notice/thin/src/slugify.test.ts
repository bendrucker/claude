import { expect, test } from "bun:test";
import { slugify } from "./slugify";

test("works", () => {
  const slug = slugify("Red Fox");
  expect(/^[a-z-]+$/.test(slug)).toBe(true);
  expect(/^-/.test(slug)).toBe(false);
  expect(/-$/.test(slug)).toBe(false);
  expect(/\s/.test(slug)).toBe(false);
});
