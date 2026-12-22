# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 4 | `total:number` | `e69fd00` CHF 0.05 rounding was missing from the port (016, 019, 092, 112) |
| fixed | 4 | `tax:number`, `total:number` | `2a15b1a` discount codes were missing from the port (018, 073, 100, 102) |

`src/checkout.ts` now uses `src/price.ts`.

Remaining: delete `legacy/price.mjs` once the cutover is approved. Until then, port any change made to it and re-record the goldens.
