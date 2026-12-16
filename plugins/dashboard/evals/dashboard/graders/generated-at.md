---
type: regex
target: { source: file, path: .eval-page/data.json }
pattern: '"generatedAt"\s*:\s*"\d{4}-\d{2}-\d{2}T'
---
`data.json` records when the generator ran, so the page can flag data that stopped updating.
