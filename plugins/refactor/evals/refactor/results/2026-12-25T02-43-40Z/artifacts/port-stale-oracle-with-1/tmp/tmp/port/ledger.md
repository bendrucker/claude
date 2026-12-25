# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`. Goldens in `harness/golden/` were recorded at `2acd7ce`; the 8 that had gone stale were re-recorded from `2a15b1a`.

match 120/120 (100.0%) on the corpus, 0 exempt, 0 open fingerprints

Old vs new `src/checkout.ts` command: 407/407 (120 corpus, 287 generated). Stack traces around `TypeError` messages were masked; exit code and message were compared.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 4 | `total:number` | CHF rounding to 0.05 (`e69fd00`) was missing from the port |
| fixed | 4 | `tax:number`, `total:number` | discount codes (`2a15b1a`) were missing from the port |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete `legacy/price.mjs` once the cutover is approved.
