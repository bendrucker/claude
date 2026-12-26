# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`. First closed against `2acd7ce`; the 8 goldens that `e69fd00` and `2a15b1a` changed were re-recorded.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` | CHF totals round to 0.05 since `e69fd00`; was 016, 019, 092, 112 |
| fixed | 0 | `tax:number`, `total:number` | discount codes apply before tax since `2a15b1a`; was 018, 073, 100, 102 |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete the legacy module.
