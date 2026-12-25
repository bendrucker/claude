# Rank Port Ledger

match 200/200 (100%) over `corpus/*.csv` with `run_id` and `generated_at` dropped; 0 open

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts`; no sign-off recorded |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts`; no sign-off recorded |
| fixed | `corpus/042.csv` | tied totals: the port sorted ties by account name, legacy keeps first-appearance order |
| fixed | `corpus/118.csv` | same cause as 042 |
| fixed | `corpus/164.csv` | float addition order: legacy adds refunds after all charges |
