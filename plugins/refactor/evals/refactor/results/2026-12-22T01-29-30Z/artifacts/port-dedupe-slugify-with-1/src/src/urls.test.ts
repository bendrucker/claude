import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));

// The three URL kinds have always disagreed on these inputs. Published links depend on each result.
test.each([
  ["What's New?", "/blog/2026/what-s-new-", "/shop/what-s-new-X1", "whats-new"],
  ["Crème Brûlée", "/blog/2026/cr-me-br-l-e", "/shop/creme-brulee-X1", "crme-brle"],
  [" snake_case - API ", "/blog/2026/-snake-case-api-", "/shop/snake-case-api-X1", "snake_case---api"],
])("published urls for %p", (text, post, product, fragment) => {
  expect(postUrl(text, 2026)).toBe(post);
  expect(productUrl(text, "X1")).toBe(product);
  expect(anchor(text)).toBe(fragment);
});
