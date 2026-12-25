# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` | CHF rounding to 0.05 (`e69fd00`) landed in legacy after the port; 4 inputs differed (016, 019, 092, 112) |
| fixed | 0 | `tax:number`, `total:number` | discount codes (`2a15b1a`) landed in legacy after the port; 4 inputs differed (018, 073, 100, 102) |

The goldens for those 8 inputs were re-recorded from legacy at `2a15b1a`; the other 112 were already current.

`src/checkout.ts` now imports `src/price.ts`. Remaining: delete `legacy/price.mjs`. Until then, a pricing change made there does not reach checkout.
