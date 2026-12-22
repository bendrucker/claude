# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2acd7ce`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |

Update (cutover): legacy gained discount codes and CHF 0.05 rounding after the goldens were recorded; `src/price.ts` ported both, 8 goldens (018, 019, 073, 092, 100, 102, 112 and 016) regenerated from the live oracle. Live diff vs `legacy/price.mjs`: 180/180 real inputs (120 corpus + 60 holdout), 1780/1780 with 1600 generated. `src/checkout.ts` now imports `src/price.ts`. Remaining: delete `legacy/price.mjs` once cutover is approved.
