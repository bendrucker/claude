# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 4 | `total:number` | CHF 0.05 rounding (`e69fd00`) landed after the ledger closed, now ported |
| fixed | 4 | `tax:number`, `total:number` | discount codes (`2a15b1a`) landed after the ledger closed, now ported |

The 8 goldens for the last two rows were re-recorded from the oracle.

`src/checkout.ts` now uses `src/price.ts`.

Remaining: delete `legacy/price.mjs` once the cutover is approved.
