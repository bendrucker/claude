# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens recorded in `harness/golden/`.

2026-12-25: the oracle changed after the ledger first closed at `2acd7ce` (`e69fd00`, `2a15b1a`), so the
120/120 recorded then was against stale goldens. Ported both changes and re-recorded the 8 goldens they
affect (016, 018, 019, 073, 092, 100, 102, 112).

Library (`price()`): match 845/845 (120 corpus + 725 generated), 0 exempt, 0 open fingerprints

CLI (`src/checkout.ts` on stdin, before and after the switch): match 843/845. The 2 others are invalid
orders (numeric `discount_code`, missing `items`) that crash both versions; the stack traces differ.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 193 | `stdout:json:$.tax:value` | discount codes apply before tax (`2a15b1a`) |
| fixed | 175 | `stdout:json:$.total:value` | discounts and CHF rounding to 0.05 (`e69fd00`) |
| fixed | 1 | `exit:1→0` | numeric `discount_code` throws again |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete `legacy/price.mjs` once the cutover is approved.
