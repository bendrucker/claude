# Rank Port Ledger

match 200/200 (100%), 2 exempt, 0 open

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv` | tie order: legacy sort is stable, new code tie-broke by localeCompare |
| fixed | `corpus/118.csv` | tie order: legacy sort is stable, new code tie-broke by localeCompare |
| fixed | `corpus/164.csv` | legacy adds refunds after all charges; float order differed |
