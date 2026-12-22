# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv`, `118.csv` | ties: legacy keeps first-seen order; port added a `localeCompare` tiebreak. Removed. |
| fixed | `corpus/164.csv` | legacy applies refunds after all charges (float order). Port summed in file order. Now two-phase. |
