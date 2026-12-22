# Rank Port Ledger

match 200/200 corpus (100%); also 75/75 holdout CSVs from `test/samples.bin`, 12/12 hand-written edge cases, 2000/2000 generated inputs. 2 exempt, 0 open.

| Status | Field / Input | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv`, `corpus/118.csv` | port broke ties alphabetically; legacy keeps first-seen order (stable sort). Changes who `bin/payout.ts` pays. Tie-break removed. |
| fixed | `corpus/164.csv` | port summed refunds inline; legacy applies refunds after all charges, which changes float rounding. Port now uses legacy order. |
