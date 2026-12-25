# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` (CH) | `e69fd00` rounded CHF totals to 0.05 in legacy after the port; was 4 inputs (016, 019, 092, 112) |
| fixed | 0 | `tax:number`, `total:number` (discount code) | `2a15b1a` added discount codes to legacy after the port; was 4 inputs (018, 073, 100, 102) |

The goldens were first recorded at `2acd7ce`. The 8 inputs above were re-recorded from legacy at `2a15b1a`; the other 112 did not change.

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete the legacy module.
