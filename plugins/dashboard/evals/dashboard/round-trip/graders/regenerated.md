---
type: regex
target: { source: file, path: tmp/dashboards/imports/data.json }
pattern: '"id"\s*:\s*"reports/2026-q3\.csv",\s*"status"\s*:\s*"imported"'
---
The generator reran after the retry, so the dashboard's `data.json` on disk shows the file as imported.
