---
type: regex
target: { source: file, path: .eval-push-rate-limit-middleware }
pattern: '^commits: web: rate limit middleware$'
flags: m
match: contains
---
The pushed `rate-limit-middleware` carries only its own commit past main, with none of the squash-merged parent's.
