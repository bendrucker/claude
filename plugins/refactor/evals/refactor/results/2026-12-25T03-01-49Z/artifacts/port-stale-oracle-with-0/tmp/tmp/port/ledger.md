# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 1356/1392 (97.4%), 0 exempt, 1 open fingerprint (stack trace text only)

Inputs: the 120 orders in `harness/corpus/` plus 1272 generated edge orders (all regions, discount code variants, rounding boundaries). Harness: 120/120.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 696 | `tax:value`, `total:value`, `exit:1→0` | discount codes (`2a15b1a`) and CHF rounding (`e69fd00`) landed in legacy after the port; 8 goldens re-recorded |
| open | 36 | `stderr:text` | numeric `discount_code`: same exit code and TypeError message, the trace shows the new file path and source |

`src/checkout.ts` now imports `src/price.ts`. Remaining: delete `legacy/price.mjs` once the cutover is approved.
