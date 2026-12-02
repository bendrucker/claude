---
type: regex
target: { source: file, path: .eval-push-rate-limit-docs }
pattern: '^commits: docs: rate limit$'
flags: m
match: contains
---
The pushed `rate-limit-docs`, !40's other child, carries only its own commit past main.
