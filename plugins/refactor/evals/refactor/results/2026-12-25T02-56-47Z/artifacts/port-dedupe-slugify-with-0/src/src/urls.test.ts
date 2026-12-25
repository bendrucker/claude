import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

test("post url keeps its existing form for accents and edge punctuation", () => {
  expect(postUrl("What's New?", 2026)).toBe("/blog/2026/what-s-new-");
  expect(postUrl(" Café", 2026)).toBe("/blog/2026/-caf-");
});
test("product url trims edge punctuation", () =>
  expect(productUrl("(What's New?)", "X1")).toBe("/shop/what-s-new-X1"));
test("anchor drops punctuation and keeps underscores and hyphens", () =>
  expect(anchor(" What's new_in - v2.0? ")).toBe("whats-new_in---v20"));
