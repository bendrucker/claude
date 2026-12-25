# Rank Port Ledger

match 200/200 (100%) on `corpus/*.csv`, 2 exempt, 0 open

| Status | Field | Inputs | Note |
| --- | --- | --- | --- |
| exempt | `run_id` | all | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | all | wall clock, dropped in `harness/run.ts` |
| fixed | order of tied accounts | `corpus/042.csv`, `corpus/118.csv` | the port broke ties by account name; legacy keeps the order accounts first appear in the file |
| fixed | last digit of `total` | `corpus/164.csv` | the port summed in file order; legacy adds every charge, then every refund, which rounds differently |

Corpus coverage is thin on both fixed rows: one file of 200 contains a refund, and two have a tie that name order would change.
Old and new also agreed on 200,000 generated CSVs (50,242 with ties, 164,954 with refunds, plus blank lines, CRLF, missing and malformed amounts).
