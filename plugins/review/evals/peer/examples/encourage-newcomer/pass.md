---
fail: []
---
<comments>
**src/pricing.ts** `applyDiscount`

`pct` is a whole-number percent, so `price * pct` with 15 takes off 15x the price and the result goes negative. Divide by 100.
</comments>
