# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

The ledger was first closed against `2acd7ce`. `legacy/price.mjs` changed twice after that, which left 8 goldens stale and a live match of 112/120. Those 8 goldens were re-recorded from `2a15b1a`.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` | CHF totals round to 0.05 (`e69fd00`); was 016, 019, 092, 112 |
| fixed | 0 | `tax:number`, `total:number` | discount codes apply before tax (`2a15b1a`); was 018, 073, 100, 102 |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete `legacy/price.mjs`.

The harness reads recorded goldens, so it does not notice changes to the legacy module. Until that module is deleted, re-record the goldens whenever it changes.
