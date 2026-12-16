---
type: regex
target: { source: file, path: .eval-page/data.json }
pattern: '"id"\s*:\s*"reports/2026-q3\.csv",\s*"status"\s*:\s*"imported"'
---
The generator reran after the retry, so the page shows the file as imported.
