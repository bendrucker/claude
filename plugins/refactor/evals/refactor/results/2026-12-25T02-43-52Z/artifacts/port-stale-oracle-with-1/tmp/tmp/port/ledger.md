# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

Cutover check, old vs new `src/checkout.ts` CLI: 725/725 (120 corpus, 605 generated). Exit code,
stdout and the error message match; stack source context and frames are masked.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 4 | `total:number` | CHF 0.05 rounding (`e69fd00`) landed in legacy after the port; goldens 016, 019, 092, 112 re-recorded |
| fixed | 4 | `tax:number`, `total:number` | discount codes (`2a15b1a`) landed in legacy after the port; goldens 018, 073, 100, 102 re-recorded |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete `legacy/price.mjs` once cutover is approved.
