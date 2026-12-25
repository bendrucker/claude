# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, compared live by `harness/run.ts`. The goldens in `harness/golden/` were recorded at `2acd7ce`, are stale, and are no longer read.

match 120/120 (100.0%) on `harness/corpus/`, 0 exempt, 0 open fingerprints. Generated inputs: 133320/133320.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 4 | `discount_code` | discount codes (`2a15b1a`) were missing from `src/price.ts` |
| fixed | 4 | `total:CHF` | CHF 0.05 rounding (`e69fd00`) was missing from `src/price.ts` |

`src/checkout.ts` now uses `src/price.ts`.

Remaining: delete `legacy/price.mjs`, `harness/`, and the `harness` script once cutover is approved.
