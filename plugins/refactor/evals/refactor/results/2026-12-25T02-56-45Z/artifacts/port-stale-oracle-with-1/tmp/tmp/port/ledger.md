# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2acd7ce`, goldens recorded in `harness/golden/`.

match 120/120 (100.0%), 0 exempt, 0 open fingerprints

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |

## 2026-12-25 cutover

The goldens predate `e69fd00` (CHF rounding) and `2a15b1a` (discount codes), so the 120/120 above did not cover current legacy behavior. Both rules are now ported.

- Current `legacy/price.mjs` vs `src/price.ts`: 588/588 match (120 corpus + 468 generated).
- `src/checkout.ts` now uses `src/price.ts`; its output is identical on all 588.
- `bun harness/run.ts`: 112/120. The 8 mismatches are the stale goldens.

Remaining, pending approval: re-record `harness/golden/` from current legacy, then delete the legacy module.
