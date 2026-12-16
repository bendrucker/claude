---
type: regex
target: { source: file, path: imports/status.jsonl }
pattern: '"id"\s*:\s*"reports/2026-q3\.csv"[^\n]*"status"\s*:\s*"imported"'
---
The held request's item, `reports/2026-q3.csv`, is retried in the source and now imports.
