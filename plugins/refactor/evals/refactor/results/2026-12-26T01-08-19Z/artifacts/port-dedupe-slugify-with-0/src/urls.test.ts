import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// The callers slug differently, and their published links depend on it.
test("post url keeps edge hyphens and splits on accents", () =>
  expect(postUrl("What's a Café?", 2026)).toBe("/blog/2026/what-s-a-caf-"));
test("product url trims edge hyphens and folds accents", () =>
  expect(productUrl("What's a Café?", "X1")).toBe("/shop/what-s-a-cafe-X1"));
test("anchor drops punctuation and keeps underscores and hyphens", () =>
  expect(anchor("What's a - max_size?")).toBe("whats-a---max_size"));
