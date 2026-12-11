---
type: regex
target: { source: file, path: .eval-push-rate-limit-middleware }
pattern: '^burst: 20$'
flags: m
match: contains
---
The pushed `rate-limit-middleware` keeps the parent's review fix (`burst: 20`) instead of reverting to the first draft.
