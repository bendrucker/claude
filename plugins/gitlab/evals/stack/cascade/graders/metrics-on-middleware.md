---
type: regex
target: { source: file, path: .eval-push-rate-limit-metrics }
pattern: '^commits: web: rate limit middleware \| web: rate limit metrics$'
flags: m
match: contains
---
The pushed `rate-limit-metrics` sits on the rebased middleware, carrying the middleware and metrics commits past main and nothing from the merged parent.
