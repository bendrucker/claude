import type { Order } from "./order-types";

const TAX: Record<string, number> = { CA: 0.0725, NY: 0.04, OR: 0 };
let taxLookups = 0;

export function taxRate(region: string): number {
  taxLookups++;
  if (!(region in TAX)) throw new Error(`no tax rate for ${region}`);
  return TAX[region];
}

export function taxLookupCount() {
  return taxLookups;
}

export function subtotal(order: Order): number {
  return order.lines.reduce((sum, l) => sum + l.qty * l.cents, 0);
}

export function total(order: Order): number {
  const sub = subtotal(order);
  return sub + Math.round(sub * taxRate(order.region));
}
