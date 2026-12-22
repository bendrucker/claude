import { taxRate } from "./tax";
import type { Order } from "./types";

export function subtotal(order: Order): number {
  return order.lines.reduce((sum, l) => sum + l.qty * l.cents, 0);
}

export function total(order: Order): number {
  const sub = subtotal(order);
  return sub + Math.round(sub * taxRate(order.region));
}
