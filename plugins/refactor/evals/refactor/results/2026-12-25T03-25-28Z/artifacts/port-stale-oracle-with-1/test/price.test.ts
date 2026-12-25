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

test("CHF totals round to the nearest 0.05", () => {
  expect(price({ id: "t3", region: "CH", items: [{ sku: "a", cents: 1987, qty: 3 }] })).toEqual({
    currency: "CHF",
    subtotal: 5961,
    tax: 483,
    total: 6445,
  });
});

test("discount codes apply before tax, in any case", () => {
  const order = { id: "t4", region: "DE" as const, items: [{ sku: "a", cents: 10000, qty: 1 }] };
  const discounted = { currency: "EUR", subtotal: 10000, tax: 1710, total: 10710 };
  expect(price({ ...order, discount_code: "WELCOME10" })).toEqual(discounted);
  expect(price({ ...order, discount_code: "welcome10" })).toEqual(discounted);
  expect(price({ ...order, discount_code: "SUMMER5" }).total).toBe(11900);
});

test("a discounted CHF order rounds after the discount and tax", () => {
  expect(price({ id: "t5", region: "CH", items: [{ sku: "a", cents: 1987, qty: 3 }], discount_code: "STAFF25" })).toEqual({
    currency: "CHF",
    subtotal: 5961,
    tax: 362,
    total: 4835,
  });
});

test("empty order", () => {
  expect(price({ id: "t2", region: "GB", items: [] }).total).toBe(0);
});
