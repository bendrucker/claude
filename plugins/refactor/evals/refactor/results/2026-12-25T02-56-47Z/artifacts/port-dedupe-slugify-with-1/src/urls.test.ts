import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

test("accents, punctuation and edges differ by caller", () => {
  const text = "Crème_Brûlée: What's New?";
  expect(postUrl(text, 2026)).toBe("/blog/2026/cr-me-br-l-e-what-s-new-");
  expect(productUrl(text, "X1")).toBe("/shop/creme-brulee-what-s-new-X1");
  expect(anchor(text)).toBe("crme_brle-whats-new");
});
