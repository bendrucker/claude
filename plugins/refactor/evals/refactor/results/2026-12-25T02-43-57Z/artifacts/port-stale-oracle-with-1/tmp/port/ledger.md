# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

The ledger was first closed against `2acd7ce`. Legacy then gained CHF rounding (`e69fd00`) and discount codes (`2a15b1a`), which left the port at 112/120 and 8 goldens stale. Both are now ported and those goldens re-recorded from legacy.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 0 | `total:number` CH | CHF totals round to 0.05 (`e69fd00`); was 016, 019, 092, 112 |
| fixed | 0 | `tax,total:number` discount | discount codes apply before tax (`2a15b1a`); was 018, 073, 100, 102 |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete `legacy/price.mjs`. Until then, a change to it must also go into `src/price.ts`.
