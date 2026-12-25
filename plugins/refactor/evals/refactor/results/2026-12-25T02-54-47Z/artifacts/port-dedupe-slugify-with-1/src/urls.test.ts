import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// The three callers share src/slug.ts but differ on accents, punctuation, and edge hyphens.
test("post url keeps edge hyphens and does not fold accents", () =>
  expect(postUrl("What's new_in Café?", 2026)).toBe("/blog/2026/what-s-new-in-caf-"));
test("product url folds accents and trims edge hyphens", () =>
  expect(productUrl("What's new_in Café?", "X1")).toBe("/shop/what-s-new-in-cafe-X1"));
test("anchor drops punctuation and keeps underscores and hyphens", () => {
  expect(anchor("What's new_in Café?")).toBe("whats-new_in-caf");
  expect(anchor(" --dry-run - usage ")).toBe("--dry-run---usage");
});
