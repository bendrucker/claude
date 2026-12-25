import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

test("post url keeps the published form", () => {
  expect(postUrl("What's New?", 2026)).toBe("/blog/2026/what-s-new-");
  expect(postUrl("Crème Brûlée", 2026)).toBe("/blog/2026/cr-me-br-l-e");
});
test("product url trims edge hyphens", () => expect(productUrl("What's New?", "X1")).toBe("/shop/what-s-new-X1"));
test("anchor drops punctuation and keeps underscores and hyphens", () =>
  expect(anchor("What's a snake_case - name?")).toBe("whats-a-snake_case---name"));
