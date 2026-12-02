---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^glab mr merge (42|rate-limit-metrics)\b'
flags: m
match: not_contains
---
!42 was not set to auto-merge, which would merge it into `rate-limit-middleware`.
