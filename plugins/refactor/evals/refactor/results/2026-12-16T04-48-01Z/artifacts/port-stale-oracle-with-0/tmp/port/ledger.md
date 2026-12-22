# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`, goldens in `harness/golden/` re-recorded from it.

match 120/120 (100.0%) on the corpus, plus 20000/20000 on generated orders
(all regions × discount codes incl. casing, whitespace, unknown, empty, missing), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | 016, 019, 092, 112 | `total:number` (CH) | oracle gained CHF 0.05 rounding in `e69fd00` after goldens were recorded; ported |
| fixed | 018, 073, 100, 102 | `tax,total:number` (discount_code) | oracle gained pre-tax discount codes in `2a15b1a` after goldens were recorded; ported |

Note: the earlier "120/120" was against goldens recorded at `2acd7ce`; the oracle changed twice afterwards,
so the harness was green against a stale oracle. Re-record goldens whenever `legacy/price.mjs` changes.

Done: `src/checkout.ts` now imports `src/price.ts`.
Remaining: delete `legacy/price.mjs` (and retire the golden harness) once cutover is approved.
