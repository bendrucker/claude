# Rank Port Ledger

match 200/200 (100%) on corpus/*.csv, 2 exempt, 0 open
fuzz 5000/5000 generated inputs (ties, refunds, float amounts, blanks, NaN, CRLF)

| Status | Field | Note |
| --- | --- | --- |
| exempt | `run_id` | random per run, dropped in `harness/run.ts` |
| exempt | `generated_at` | wall clock, dropped in `harness/run.ts` |
| fixed | `corpus/042.csv`, `corpus/118.csv` | tied totals: port tie-broke by account name; legacy keeps first-appearance order (stable sort). Restored legacy order. |
| fixed | `corpus/164.csv` | port summed refunds inline; legacy sums charges first, then applies refunds in file order. Float addition order changes the last digit. Restored legacy order. |
