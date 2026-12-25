# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | ties sorted by name; now keep first-seen order |
| fixed | `corpus/118.csv` | ties sorted by name; now keep first-seen order |
| fixed | `corpus/164.csv` | refunds were summed inline; now applied after all charges |
