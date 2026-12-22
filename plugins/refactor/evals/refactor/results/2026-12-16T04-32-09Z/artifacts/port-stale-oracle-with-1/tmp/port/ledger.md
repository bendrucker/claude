# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2acd7ce`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |

Remaining: switch `src/checkout.ts` from `legacy/price.mjs` to `src/price.ts`, then delete the legacy module.

## Cutover addendum

Oracle drifted after the ledger closed: `e69fd00` (CHF rounds to 0.05) and `2a15b1a` (discount codes before tax) changed `legacy/price.mjs` but not `src/price.ts` or `harness/golden/`.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 8 of 120 corpus | `total:number`, `tax:number` | ported both legacy changes into `src/price.ts` |
| open | 8 of 120 corpus | goldens stale | `harness/golden/` predates both commits, so `bun harness/run.ts` reports 112/120; goldens need re-recording from legacy |

Live legacy-vs-new diff (120 corpus + 1160 generated across all regions and codes incl. mixed case, unknown, empty): 1280/1280.
