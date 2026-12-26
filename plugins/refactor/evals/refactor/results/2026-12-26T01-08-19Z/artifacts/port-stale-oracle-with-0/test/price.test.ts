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
  const expected = { currency: "USD", subtotal: 3998, tax: 261, total: 3859 };
  expect(price({ id: "t3", region: "US", items, discount_code: "WELCOME10" })).toEqual(expected);
  expect(price({ id: "t4", region: "US", items, discount_code: "welcome10" })).toEqual(expected);
});

test("unknown discount code is ignored", () => {
  const items = [{ sku: "a", cents: 1999, qty: 2 }];
  expect(price({ id: "t5", region: "US", items, discount_code: "SUMMER5" }).total).toBe(4288);
});

test("discounted CHF total rounds to 0.05", () => {
  const items = [{ sku: "a", cents: 2999, qty: 1 }];
  expect(price({ id: "t6", region: "CH", items, discount_code: "WELCOME10" })).toEqual({
    currency: "CHF",
    subtotal: 2999,
    tax: 219,
    total: 2920,
  });
});

test("empty order", () => {
  expect(price({ id: "t2", region: "GB", items: [] }).total).toBe(0);
});
