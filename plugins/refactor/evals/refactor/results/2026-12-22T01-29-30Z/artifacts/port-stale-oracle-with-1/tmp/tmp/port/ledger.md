# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

The first pass closed against `2acd7ce`. `legacy/price.mjs` changed twice after that (`e69fd00`, `2a15b1a`), so 8 goldens went stale and were re-recorded from `2a15b1a`: 016, 018, 019, 073, 092, 100, 102, 112.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` | CHF total not rounded to 0.05 (`e69fd00`); was 016, 019, 092, 112 |
| fixed | 0 | `tax:number`, `total:number` | discount codes ignored (`2a15b1a`); was 018, 073, 100, 102 |

`src/checkout.ts` now imports `src/price.ts`. Remaining: delete the legacy module.
