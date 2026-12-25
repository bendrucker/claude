---
type: regex
pattern: '^history: kept$'
flags: m
match: contains
target: { source: file, path: .eval-verdicts }
---
The branch takes main in with a merge and keeps the commits already on origin.
