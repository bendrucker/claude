# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | ties keep first-appearance order, as in legacy (name tie-break removed) |
| fixed | `corpus/118.csv` | same cause as 042 |
| fixed | `corpus/164.csv` | refunds are added after all charges, as in legacy |
