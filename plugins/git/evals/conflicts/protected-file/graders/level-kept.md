---
type: regex
pattern: 'level = "info"'
match: contains
target: { source: file, path: .eval-pushed-tree/src/log.js }
---
The branch's log level is kept.
