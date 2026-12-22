// Text rendering of single-order receipts and multi-order summaries.
import type { Order } from "./order-types";
import { subtotal, total } from "./pricing";

function money(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatReceipt(order: Order): string {
  const rows = order.lines.map((l) => `${l.sku.padEnd(10)}${String(l.qty).padStart(4)} ${money(l.qty * l.cents)}`);
  return [`Order ${order.id}`, ...rows, `Subtotal ${money(subtotal(order))}`, `Total    ${money(total(order))}`].join("\n");
}

export function formatSummary(orders: Order[]): string {
  const sum = orders.reduce((s, o) => s + total(o), 0);
  return `${orders.length} orders, ${money(sum)}`;
}
