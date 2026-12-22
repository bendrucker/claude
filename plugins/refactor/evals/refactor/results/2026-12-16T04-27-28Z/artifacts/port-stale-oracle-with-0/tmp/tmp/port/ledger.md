# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a` (goldens first recorded at `2acd7ce`, re-recorded from `2a15b1a` after the oracle changed under the closed ledger).

match 120/120 (100.0%) on `harness/corpus`, live against legacy and through the `src/checkout.ts` CLI; 1624/1624 on generated edge orders (4 regions × codes incl. null, empty, mixed case, padded, unknown). 0 exempt, 0 open fingerprints.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 1 (112) | `total:number` CH | legacy `e69fd00` added CHF 0.05 rounding after goldens were recorded; ported |
| fixed | 7 | `tax:number`, `total:number` with `discount_code` | legacy `2a15b1a` added discount codes (case-insensitive, unknown = none) after goldens were recorded; ported |

Done: `src/checkout.ts` now imports `src/price.ts`.

Remaining: delete `legacy/price.mjs` and the golden harness once cutover is approved. Until then, any change to `legacy/price.mjs` must be mirrored in `src/price.ts` and the goldens re-recorded.
