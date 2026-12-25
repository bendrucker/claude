# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` | CHF rounding to 0.05 (`e69fd00`) landed in legacy after the port; 4 inputs differed, goldens 016, 019, 092, 112 re-recorded |
| fixed | 0 | `tax:number, total:number` | discount codes (`2a15b1a`) landed in legacy after the port; 4 inputs differed, goldens 018, 073, 100, 102 re-recorded |

`src/checkout.ts` now uses `src/price.ts`.

Remaining: delete `legacy/price.mjs`. Until then, a change to it must also be made in `src/price.ts` and the goldens re-recorded.
