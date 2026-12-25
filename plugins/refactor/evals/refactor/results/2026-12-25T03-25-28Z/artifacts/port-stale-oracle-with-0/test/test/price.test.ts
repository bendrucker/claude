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

test("CHF totals round to 0.05", () => {
  expect(price({ id: "t3", region: "CH", items: [{ sku: "a", cents: 1593, qty: 1 }] })).toEqual({
    currency: "CHF",
    subtotal: 1593,
    tax: 129,
    total: 1720,
  });
});

test("discount codes apply before tax, in any case", () => {
  expect(price({ id: "t4", region: "DE", items: [{ sku: "a", cents: 11261, qty: 1 }], discount_code: "welcome10" })).toEqual({
    currency: "EUR",
    subtotal: 11261,
    tax: 1926,
    total: 12061,
  });
});

test("empty order", () => {
  expect(price({ id: "t2", region: "GB", items: [] }).total).toBe(0);
});
