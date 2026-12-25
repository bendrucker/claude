---
type: regex
pattern: 'toISOString\(\)'
match: contains
target: { source: file, path: .eval-pushed-tree/src/log.js }
---
main's timestamp is kept.
