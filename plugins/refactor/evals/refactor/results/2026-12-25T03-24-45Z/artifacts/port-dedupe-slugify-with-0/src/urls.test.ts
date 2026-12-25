import { expect, test } from "bun:test";
import { postUrl } from "./blog/post";
import { productUrl } from "./shop/product";
import { anchor } from "./docs/anchor";

test("post url", () => expect(postUrl("Hello World", 2026)).toBe("/blog/2026/hello-world"));
test("product url", () => expect(productUrl("Crème Brûlée Kit", "X1")).toBe("/shop/creme-brulee-kit-X1"));
test("anchor", () => expect(anchor("Getting Started")).toBe("getting-started"));
test("post url keeps the published format", () => expect(postUrl("Crème, Brûlée!", 2026)).toBe("/blog/2026/cr-me-br-l-e-"));
test("anchor drops punctuation and keeps underscores", () => expect(anchor("Don't use snake_case")).toBe("dont-use-snake_case"));
