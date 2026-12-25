# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | tied totals were sorted by account name; now keep input order like legacy |
| fixed | `corpus/118.csv` | same cause as 042 |
| fixed | `corpus/164.csv` | refunds were added in line order; now added after all charges like legacy |
