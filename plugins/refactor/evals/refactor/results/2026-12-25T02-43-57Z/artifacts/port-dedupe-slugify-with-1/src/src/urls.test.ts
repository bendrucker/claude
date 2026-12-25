import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// Published URLs depend on these differences between callers.
test("post url hyphenates accents and keeps a trailing hyphen", () =>
  expect(postUrl("What's a Café?", 2026)).toBe("/blog/2026/what-s-a-caf-"));
test("product url folds accents and trims hyphens", () =>
  expect(productUrl("What's a Café?", "X1")).toBe("/shop/what-s-a-cafe-X1"));
test("anchor drops punctuation and keeps underscores and repeated hyphens", () =>
  expect(anchor("What's a Café? - snake_case")).toBe("whats-a-caf---snake_case"));
