# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open inputs

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | order of tied accounts (`corpus/042.csv`, `corpus/118.csv`) | port broke ties alphabetically; legacy keeps first-appearance order |
| fixed | `total` last digit (`corpus/164.csv`) | port summed in file order; legacy adds refunds after all charges |
