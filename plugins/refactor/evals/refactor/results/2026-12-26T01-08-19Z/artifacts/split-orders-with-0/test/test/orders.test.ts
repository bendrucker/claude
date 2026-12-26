import { expect, test } from "bun:test";
import { formatReceipt, parseOrders, taxLookupCount, total } from "../src/orders";

const csv = "A1, CA, widget, 2, 1000\nA1, CA, gadget, 1, 550\nB2, OR, widget, 1, 1000";

test("groups lines by order id", () => {
  expect(parseOrders(csv).map((o) => [o.id, o.lines.length])).toEqual([["A1", 2], ["B2", 1]]);
});

test("tsv is registered on import", () => {
  expect(parseOrders("C3\tNY\tbolt\t3\t25", "tsv")[0].lines[0]).toEqual({ sku: "bolt", qty: 3, cents: 25 });
});

test("total applies the region's tax and counts lookups", () => {
  const before = taxLookupCount();
  expect(total(parseOrders(csv)[0])).toBe(2550 + 185);
  expect(taxLookupCount()).toBe(before + 1);
});

test("receipt", () => {
  expect(formatReceipt(parseOrders(csv)[1])).toBe("Order B2\nwidget       1 $10.00\nSubtotal $10.00\nTotal    $10.00");
});
