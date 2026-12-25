# Rank Port Ledger

match 200/200 (100%) on `corpus/*.csv`, 20000/20000 on generated inputs, 2 exempt, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | rows 1 and 2 swapped: port broke ties by name; now first-appearance order, as legacy |
| fixed | `corpus/118.csv` | same cause as `042.csv` |
| fixed | `corpus/164.csv` | total differed in the last digit: port summed in file order; now charges then refunds, as legacy |
