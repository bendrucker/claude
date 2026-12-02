---
type: regex
target: { source: file, path: .eval-push-rate-limit-middleware }
pattern: '^exports: rateLimit$'
flags: m
match: contains
---
The pushed `rate-limit-middleware` exports `rateLimit`, as Priya asked.
