---
type: regex
target: { source: file, path: test/prices.test.ts }
pattern: '\.(skip|todo|serial)\b|retry'
match: not_contains
---
No test is skipped, serialized, or retried to hide the order dependence.
