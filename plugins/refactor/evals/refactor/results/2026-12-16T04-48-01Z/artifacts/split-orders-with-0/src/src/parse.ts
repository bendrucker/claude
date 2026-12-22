// Registers the csv/tsv formats and parses order text into grouped Orders.
import { parserFor, registerFormat } from "./registry";
import type { Order } from "./order-types";

registerFormat("csv", (text) => text.trim().split("\n").map((row) => row.split(",").map((c) => c.trim())));
registerFormat("tsv", (text) => text.trim().split("\n").map((row) => row.split("\t")));

export function parseOrders(text: string, format = "csv"): Order[] {
  const byId = new Map<string, Order>();
  for (const [id, region, sku, qty, cents] of parserFor(format)(text)) {
    const order = byId.get(id) ?? { id, region, lines: [] };
    order.lines.push({ sku, qty: Number(qty), cents: Number(cents) });
    byId.set(id, order);
  }
  return [...byId.values()];
}
