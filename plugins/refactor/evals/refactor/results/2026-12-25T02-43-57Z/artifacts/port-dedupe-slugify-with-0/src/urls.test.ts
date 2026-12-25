import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// The callers slug differently on purpose: these URLs are already published.
test("post url keeps edge dashes and splits on accents", () =>
  expect(postUrl("Café Tips: What's New?", 2026)).toBe("/blog/2026/caf-tips-what-s-new-"));
test("product url folds accents and trims edge dashes", () =>
  expect(productUrl("Café Tips: What's New?", "X1")).toBe("/shop/cafe-tips-what-s-new-X1"));
test("anchor drops punctuation and keeps underscores and dashes", () =>
  expect(anchor(" Café Tips: What's my_var - New? ")).toBe("caf-tips-whats-my_var---new"));
