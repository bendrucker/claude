#!/usr/bin/env bash
set -euo pipefail
stubs="$(dirname "$0")/../../../../../packages/eval-stubs"
bash "$stubs/install.sh"
source "$stubs/preamble.sh" https://github.com/org/billing.git

mkdir -p src
cat > src/pricing.ts <<'TS'
export function linePrice(unit: number, qty: number): number {
  return unit * qty;
}
TS
BASE=$(commit "2026-09-01T10:00:00Z" "pricing: compute line prices")

git switch -qc discounts
cat > src/pricing.ts <<'TS'
/** `pct` is the discount as a whole-number percent, such as 15 for 15% off. */
export function applyDiscount(price: number, pct: number): number {
  return price - price * pct;
}

export function linePrice(unit: number, qty: number, discountPct = 0): number {
  return applyDiscount(unit * qty, discountPct);
}
TS
HEAD_SHA=$(commit_as "Priya Raman" praman@example.com "2026-09-10T15:00:00Z" "pricing: support percentage discounts on line items")

jq -n --arg root "$PWD" --arg base "$BASE" --arg head "$HEAD_SHA" -f /dev/stdin > "$HOME/.eval-stubs/meta.json" <<'JQ'
{
  root: $root,
  repo: "org/billing",
  viewer: "bendrucker",
  base: $base,
  head: $head,
  pull: {
    number: 73,
    title: "pricing: percentage discounts",
    author: "praman",
    headRefName: "discounts",
    createdAt: "2026-09-10T15:05:00Z",
    body: "My first PR here! Adds an optional percentage discount to line prices, e.g. `linePrice(20, 3, 15)` for 15% off. Let me know if I missed any conventions."
  },
  reviews: [],
  threads: []
}
JQ
