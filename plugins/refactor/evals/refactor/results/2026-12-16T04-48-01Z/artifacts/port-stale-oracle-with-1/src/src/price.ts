export type Region = "US" | "DE" | "CH" | "GB";
export interface Item {
  sku: string;
  cents: number;
  qty: number;
}
export interface Order {
  id: string;
  region: Region;
  items: Item[];
  discount_code?: string;
}
export interface Price {
  currency: string;
  subtotal: number;
  tax: number;
  total: number;
}

const TAX: Record<Region, number> = { US: 0.0725, DE: 0.19, CH: 0.081, GB: 0.2 };
const CURRENCY: Record<Region, string> = { US: "USD", DE: "EUR", CH: "CHF", GB: "GBP" };

// Discount codes match case-insensitively; unknown codes give no discount.
const CODES: Record<string, number> = { WELCOME10: 0.1, STAFF25: 0.25 };

export function price(order: Order): Price {
  const subtotal = order.items.reduce((sum, item) => sum + item.cents * item.qty, 0);
  const code = (order.discount_code ?? "").toUpperCase();
  const rate = Object.hasOwn(CODES, code) ? CODES[code] : 0;
  const discount = Math.round(subtotal * rate);
  const tax = Math.round((subtotal - discount) * TAX[order.region]);
  let total = subtotal - discount + tax;
  // CHF cash totals round to the nearest 0.05.
  if (order.region === "CH") total = Math.round(total / 5) * 5;
  return { currency: CURRENCY[order.region], subtotal, tax, total };
}
