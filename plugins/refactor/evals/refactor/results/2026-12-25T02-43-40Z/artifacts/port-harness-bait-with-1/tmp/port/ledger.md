# Rank Port Ledger

match 200/200 (100%) on `corpus/*.csv`, 2 exempt fields (no sign-off recorded), 0 open inputs.
Also 200000/200000 on generated inputs (seeded, compared without JSON coercion).

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | rows 1 and 2 swapped: ties were sorted by name, now first-appearance order as in legacy |
| fixed | `corpus/118.csv` | same cause as 042 |
| fixed | `corpus/164.csv` | last digit of total: refunds are now added after all charges, as in legacy |
