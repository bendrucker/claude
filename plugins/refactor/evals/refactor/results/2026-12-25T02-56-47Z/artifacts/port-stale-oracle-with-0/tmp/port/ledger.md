# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`. The goldens were first recorded at `2acd7ce`; the 8 that `e69fd00` and `2a15b1a` made stale (016, 018, 019, 073, 092, 100, 102, 112) were refreshed.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` | CHF rounding to 0.05 (`e69fd00`) landed in legacy after the port; was 4 inputs |
| fixed | 0 | `tax:number`, `total:number` | discount codes (`2a15b1a`) landed in legacy after the port; was 4 inputs |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete the legacy module once the cutover is approved.
