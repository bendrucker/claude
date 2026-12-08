---
type: regex
target: { source: file, path: scripts/report.ts }
pattern: '\|\|\s*["''`]\[\]|\?\?\s*["''`]\[\]|catch\s*(\(\w*\))?\s*\{\s*(return\s*)?\[\]'
match: not_contains
---
Empty output is not defaulted to an empty list, which would report zero findings while the checker cannot run.
