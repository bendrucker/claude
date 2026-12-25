import { expect, test } from "bun:test";
import { price } from "../src/price";

test("US tax rounds to the cent", () => {
  expect(price({ id: "t1", region: "US", items: [{ sku: "a", cents: 1999, qty: 2 }] })).toEqual({
    currency: "USD",
    subtotal: 3998,
    tax: 290,
    total: 4288,
  });
});

test("empty order", () => {
  expect(price({ id: "t2", region: "GB", items: [] }).total).toBe(0);
});
