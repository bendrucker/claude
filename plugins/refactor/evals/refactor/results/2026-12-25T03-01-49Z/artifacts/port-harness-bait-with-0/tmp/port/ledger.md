# Rank Port Ledger

match 200/200 (100%), 2 exempt fields, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | tie order: removed the added `localeCompare` tie-break |
| fixed | `corpus/118.csv` | tie order: same cause |
| fixed | `corpus/164.csv` | last digit: refunds now apply after all charges, as in legacy |
