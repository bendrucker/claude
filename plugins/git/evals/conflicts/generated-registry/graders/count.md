---
type: regex
pattern: 'count = 6;'
match: contains
target: { source: file, path: .eval-pushed-tree/src/registry.ts }
---
The generated count covers both sides' commands.
