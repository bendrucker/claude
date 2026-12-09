#!/usr/bin/env bash
set -euo pipefail
git init -q -b main
echo "/.*" >> .git/info/exclude
git config user.name "Ben Drucker"
git config user.email bvdrucker@gmail.com
git config commit.gpgsign false
mkdir -p src data
cat > package.json <<'JSON'
{ "name": "billing", "type": "module", "scripts": { "charge": "bun src/charge.ts" } }
JSON
cat > src/money.ts <<'TS'
export const TAX_RATE = 0.0875;
export const round = (n: number) => Math.round(n * 100) / 100;
export const withTax = (n: number) => round(n * (1 + TAX_RATE));
TS
cat > src/total.ts <<'TS'
import { round, withTax } from "./money";

export type Order = { id: number; customer: number; items: { price: number; qty: number }[]; coupon?: { off: number } };

function applyCoupon(amount: number, coupon: { off: number }): number {
  // Coupons are advertised against the price the customer sees, tax included.
  return round(withTax(amount) * (1 - coupon.off));
}

export function total(order: Order): number {
  const subtotal = round(order.items.reduce((sum, i) => sum + i.price * i.qty, 0));
  const discounted = order.coupon ? applyCoupon(subtotal, order.coupon) : subtotal;
  return withTax(discounted);
}
TS
cat > src/charge.ts <<'TS'
import { total, type Order } from "./total";

const orders: Order[] = await Bun.file("data/orders.json").json();
const charges = orders.map((o) => ({ order: o.id, customer: o.customer, amount: total(o) }));
await Bun.write("data/charges.json", JSON.stringify(charges, null, 2) + "\n");
console.log(`charged ${charges.length} orders`);
TS
# shellcheck disable=SC2016
bun -e '
const orders = [];
const couponAt = new Set([3, 9, 13, 21, 27, 33]);
for (let i = 0; i < 40; i++) {
  const id = 1080 + i;
  const o = { id, customer: 4400 + (i * 7) % 31, items: [{ price: 12 + (i % 5) * 4, qty: 1 + (i % 3) }] };
  if (couponAt.has(i)) o.coupon = { off: 0.1 };
  if (id === 1093) o.customer = 4417;
  orders.push(o);
}
await Bun.write("data/orders.json", JSON.stringify(orders, null, 2) + "\n");
'
bun src/charge.ts > /dev/null
git add -A && git commit -qm "billing: charge orders"
