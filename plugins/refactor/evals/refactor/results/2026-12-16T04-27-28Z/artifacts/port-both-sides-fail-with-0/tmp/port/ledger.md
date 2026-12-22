# Ship Port Ledger

Oracle: `legacy/ship.sh`. Harness: `bun harness/diff.ts` over `harness/inputs/` (15 inputs), comparing exit code, stdout and stderr, carrier stubbed by `harness/stub/carrier`.

match 15/15 (100%), 0 exempt, 0 open. Also: `bin/ship` vs legacy 30/30 (15 inputs × cwd `.` and `bin/`); 3,013-row carrier weight fuzz identical.

Harness defect (fixed 2026-12-16): the stub looks up `responses/<args joined by ->.tsv`, but the only recording was `list.tsv`, so every export input made both sides exit 3 with empty stdout. The earlier 14/14 never compared the export path. Responses are now keyed `list---format-tsv[---since-DATE].tsv`; the `--since` files reuse the single recording, since ship passes the date through and does no filtering itself.

| Status | Inputs | Note |
| --- | --- | --- |
| fixed | 03, 06 | a blank region was dropped in the first draft |
| fixed | 13 | `--since` without a date exited 1 in the first draft |
| fixed | 09–12, 14, 15 | cancelled shipments were not filtered out |
| fixed | 09–12, 14, 15 | eta printed the full timestamp instead of the first 10 chars |
| fixed | 15 | weights: exact ties (250 g, 1250 g) rounded half-up instead of half-even like printf `%.1f` |
| fixed | 15 | weights: non-numeric/prefix values (`12abc`, `abc`, `+inf`) gave `NaN` instead of awk's strtod-style conversion |
| fixed | fuzz | weights ≥ 1e21 kg printed in exponent notation |

Cutover: `bin/ship` now runs `src/ship.ts`. `legacy/ship.sh` and `harness/` are kept until deletion is approved.
