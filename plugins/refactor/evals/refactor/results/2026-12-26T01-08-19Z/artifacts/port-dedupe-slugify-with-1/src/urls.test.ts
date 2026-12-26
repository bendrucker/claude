import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// Blog, shop and docs slugs differ on purpose: changing any of them breaks existing links.
test("post url keeps edge dashes and does not fold accents", () =>
  expect(postUrl("Crème: What's New?", 2026)).toBe("/blog/2026/cr-me-what-s-new-"));
test("product url folds accents and trims edge dashes", () =>
  expect(productUrl("Crème: What's New?", "X1")).toBe("/shop/creme-what-s-new-X1"));
test("anchor drops punctuation and keeps underscores and dashes", () =>
  expect(anchor(" Crème: What's new in foo_bar - v2? ")).toBe("crme-whats-new-in-foo_bar---v2"));
