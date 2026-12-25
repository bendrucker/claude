# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open inputs

Also 0 mismatches over 300,000 generated inputs (cent amounts, forced ties, malformed rows).

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv`, `corpus/118.csv` | rows 1 and 2 swapped: the port broke ties by account name, legacy keeps file order |
| fixed | `corpus/164.csv` | total differs in the last digit: legacy adds refunds after all charges, the port added in file order |
