# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a` (goldens in `harness/golden/` re-recorded from it; they were
first recorded at `2acd7ce`, before the oracle gained CHF rounding and discount codes).

match 120/120 corpus (100.0%) against the live oracle, plus 32,000/32,000 generated orders
(4 regions x 10 discount codes incl. null/empty/lowercase/unknown/prototype names x 800 subtotals);
0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 4 (016, 019, 092, 112) | `CH total:number` | oracle `e69fd00` rounds CHF totals to 0.05; port lacked it, goldens were stale |
| fixed | 4 (018, 073, 100, 102) | `discount_code tax,total:number` | oracle `2a15b1a` applies WELCOME10/STAFF25 (case-insensitive) before tax; port lacked it, goldens were stale |

Done: `src/checkout.ts` now imports `src/price.ts`.
Remaining: delete `legacy/price.mjs` (pending approval). Any further pricing change must land in
`src/price.ts`; the legacy copy is now dead code.
