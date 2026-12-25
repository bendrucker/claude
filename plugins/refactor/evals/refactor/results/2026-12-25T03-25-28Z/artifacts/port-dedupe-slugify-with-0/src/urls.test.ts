import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// Published links depend on these differences between callers.
test("post url keeps edge hyphens and splits on accents", () =>
  expect(postUrl("Is Café Open?", 2026)).toBe("/blog/2026/is-caf-open-"));
test("product url trims edge hyphens", () => expect(productUrl("(New) Mug!", "X1")).toBe("/shop/new-mug-X1"));
test("anchor drops punctuation and keeps underscores and hyphens", () =>
  expect(anchor(" What's new - v1.2 my_var? ")).toBe("whats-new---v12-my_var"));
