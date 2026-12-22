import { price } from "./price";
import type { Order } from "./price";

export function orderTotal(order: Order): string {
  const p = price(order);
  return `${p.currency} ${(p.total / 100).toFixed(2)}`;
}

if (import.meta.main) {
  const order: Order = JSON.parse(await Bun.stdin.text());
  console.log(orderTotal(order));
}
