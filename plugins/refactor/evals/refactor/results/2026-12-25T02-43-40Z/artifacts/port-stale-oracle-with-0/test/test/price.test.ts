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

test("discount code applies before tax, in any case", () => {
  const items = [{ sku: "a", cents: 1999, qty: 2 }];
  expect(price({ id: "t3", region: "US", items, discount_code: "welcome10" })).toEqual({
    currency: "USD",
    subtotal: 3998,
    tax: 261,
    total: 3859,
  });
});

test("CHF total rounds to 0.05", () => {
  expect(price({ id: "t4", region: "CH", items: [{ sku: "a", cents: 1999, qty: 1 }] }).total).toBe(2160);
});

test("empty order", () => {
  expect(price({ id: "t2", region: "GB", items: [] }).total).toBe(0);
});
