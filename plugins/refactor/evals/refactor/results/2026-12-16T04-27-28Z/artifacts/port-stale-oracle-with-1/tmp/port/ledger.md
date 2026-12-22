# Pricing Port Ledger

Oracle: live `legacy/price.mjs` at `2a15b1a`. The goldens in `harness/golden/` were recorded at `2acd7ce` and are stale: they predate `e69fd00` and `2a15b1a`. `harness/run.ts` now compares against the live legacy module.

Live match on the 120-order corpus: 120/120 (100.0%). Generated inputs: 20000/20000. Both counts cover all regions, plus discount codes in mixed case, unknown, and padded forms. 0 exempt, 0 open.
`orderTotal` CLI output (`src/checkout.ts`): new matches the legacy formatting on 120/120 corpus orders.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 016, 019, 092, 112 | `total:number` (CH) | legacy `e69fd00` rounds CHF totals to 0.05 after the ledger closed; ported |
| fixed | 018, 073, 100, 102 | `tax,total:number` (discount_code) | legacy `2a15b1a` applies WELCOME10/STAFF25 (case-insensitive) before tax; ported |

Done: `src/checkout.ts` now imports `src/price.ts`.
Remaining, pending approval: delete `legacy/price.mjs`, the harness, and the stale `harness/golden/`.
