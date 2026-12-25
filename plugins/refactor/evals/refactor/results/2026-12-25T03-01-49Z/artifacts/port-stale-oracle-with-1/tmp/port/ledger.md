# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`. 8 goldens re-recorded after `e69fd00` and `2a15b1a` changed the legacy module.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 119 of 344 | `tax:value`, `total:value` | discount codes and CHF 0.05 rounding were missing from the port |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete the legacy module once the cutover is approved.
