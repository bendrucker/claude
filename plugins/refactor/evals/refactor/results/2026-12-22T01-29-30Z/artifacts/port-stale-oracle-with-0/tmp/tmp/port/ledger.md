# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` (CH) | legacy began rounding CHF totals to 0.05 in `e69fd00`, after the goldens were recorded; was 016, 019, 092, 112 |
| fixed | 0 | `tax,total:number` (discount) | legacy began applying discount codes before tax in `2a15b1a`, after the goldens were recorded; was 018, 073, 100, 102 |

The goldens for those 8 inputs were re-recorded from legacy at `2a15b1a`; the other 112 were unchanged.

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete the legacy module.
