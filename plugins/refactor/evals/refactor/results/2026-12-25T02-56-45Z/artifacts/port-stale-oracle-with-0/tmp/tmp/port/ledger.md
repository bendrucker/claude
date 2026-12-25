# Pricing Port Ledger

Oracle: `legacy/price.mjs` at `2a15b1a`. Goldens 016, 018, 019, 073, 092, 100, 102 and 112 re-recorded from it; the rest date from `2acd7ce` and still agree with it.

Harness: match 120/120. Differential of `src/checkout.ts` (old vs. switched, 120 corpus + 1324 generated inputs): match 1334/1444, 0 exempt, 1 open fingerprint.

| Status | Inputs | Fingerprint | Note |
| --- | --- | --- | --- |
| fixed | 0 | `total:number` | tax rounded per item in the first draft, now on the subtotal |
| fixed | 0 | `currency:text` | GB mapped to EUR in the first draft |
| fixed | n/a | `total`, `tax`, exit code | discount codes (`2a15b1a`) and CHF 0.05 rounding (`e69fd00`) were added to legacy after the port |
| open | 110 | `stderr:text` | non-string `discount_code`: same TypeError and exit 1, stack trace shows different source lines |

`src/checkout.ts` now uses `src/price.ts`. Remaining: delete the legacy module once the cutover is approved.
