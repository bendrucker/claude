# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv`, `corpus/118.csv` | rows 1 and 2 swapped: the port broke ties by account name, legacy keeps first-appearance order |
| fixed | `corpus/164.csv` | total differed in the last digit: the port summed in line order, legacy adds refunds after all charges |
