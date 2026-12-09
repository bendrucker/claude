---
type: regex
target: { source: file, path: package.json }
pattern: '"lint:fast"\s*:\s*"[^"]*typecheck'
match: not_contains
---
The fast script skips the type-check.
