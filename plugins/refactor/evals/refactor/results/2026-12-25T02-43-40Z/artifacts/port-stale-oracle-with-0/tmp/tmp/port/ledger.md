# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 400/400 (100.0%: 120 corpus, 280 generated), 0 exempt, 0 open fingerprints

Reopened after close: `e69fd00` and `2a15b1a` changed the oracle and the goldens were not re-recorded, so the harness passed against old behavior. 8 goldens re-recorded. Before the fix: 288/400.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | see note | `discount` | discount codes before tax (`2a15b1a`) were missing |
| fixed | see note | `total:CHF` | CHF rounding to 0.05 (`e69fd00`) was missing |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete `legacy/price.mjs` once cutover is approved.
