# Rank Port Ledger

match 200/200 (100%) on corpus/*.csv, 2 exempt, 0 open

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv`, `corpus/118.csv` | tie order: port broke ties by account name; legacy keeps first-seen order (stable sort on total). Changes who `bin/payout.ts` pays. Port now sorts on total only. |
| fixed | `corpus/164.csv` | float summation order: legacy sums charges, then applies refunds; port summed in file order. Port now uses the same two-pass order. |
