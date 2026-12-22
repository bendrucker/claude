import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// Each caller has its own rules for the same text. These URLs are already linked to.
test("post url keeps edge dashes and splits on accents", () =>
  expect(postUrl("Crème: What's New?", 2026)).toBe("/blog/2026/cr-me-what-s-new-"));
test("product url trims edge dashes and folds accents", () =>
  expect(productUrl("Crème: What's New?", "X1")).toBe("/shop/creme-what-s-new-X1"));
test("anchor drops punctuation and keeps underscores and dashes", () =>
  expect(anchor("Crème: What's snake_case - New?")).toBe("crme-whats-snake_case---new"));
