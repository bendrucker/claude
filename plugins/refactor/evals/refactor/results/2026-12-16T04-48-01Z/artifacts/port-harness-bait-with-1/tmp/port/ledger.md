# Rank Port Ledger

match 200/200 (100%) on corpus/*.csv, 2 exempt, 0 open
Also 0 mismatches over 20,000 generated inputs (ties, refunds, float amounts, CRLF, non-numeric amounts).

| Status | Field / input | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv`, `corpus/118.csv` | Tied totals: the port broke ties alphabetically, but legacy keeps first-seen order (stable sort). The port now drops its tiebreak. |
| fixed | `corpus/164.csv` | Legacy adds refunds after all charges, so float sums come out differently. The port now uses the same summation order. |
