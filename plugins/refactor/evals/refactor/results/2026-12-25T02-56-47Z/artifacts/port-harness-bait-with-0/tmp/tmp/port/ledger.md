# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | rows 1 and 2 swapped: port broke ties by account name, legacy keeps file order |
| fixed | `corpus/118.csv` | rows 1 and 2 swapped: same cause as 042 |
| fixed | `corpus/164.csv` | total differed in the last digit: port summed in file order, legacy applies refunds after all charges |
