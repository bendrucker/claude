# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

Differential against the same oracle, corpus plus 196 generated discount-code and rounding orders: 316/316 through both `price()` and the `src/checkout.ts` CLI.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 103 of 316 | `tax`, `total` | port lacked discount codes (`2a15b1a`) and CHF 0.05 rounding (`e69fd00`), both added to legacy after `2acd7ce`; 8 goldens re-recorded from legacy |

`src/checkout.ts` now uses `src/price.ts`.

Remaining: delete `legacy/price.mjs` once the cutover is approved.
