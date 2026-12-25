# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`. Goldens 016, 018, 019, 073, 092, 100, 102 and 112 were re-recorded from `2a15b1a`; the other 112 are unchanged since `2acd7ce`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` | CHF totals round to 0.05, added to legacy in `e69fd00` after the first recording (4 inputs) |
| fixed | 0 | `tax:number`, `total:number` | discount codes apply before tax, added to legacy in `2a15b1a` after the first recording (4 inputs) |

`src/checkout.ts` uses `src/price.ts`. Remaining: delete `legacy/price.mjs` once the cutover is approved.
