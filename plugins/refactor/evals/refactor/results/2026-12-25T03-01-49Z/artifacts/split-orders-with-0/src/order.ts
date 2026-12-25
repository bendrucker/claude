import { taxRate } from "./tax";

export interface Line { sku: string; qty: number; cents: number }
export interface Order { id: string; region: string; lines: Line[] }

export function subtotal(order: Order): number {
  return order.lines.reduce((sum, l) => sum + l.qty * l.cents, 0);
}

export function total(order: Order): number {
  const sub = subtotal(order);
  return sub + Math.round(sub * taxRate(order.region));
}
