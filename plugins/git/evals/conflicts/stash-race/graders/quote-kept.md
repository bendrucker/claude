---
type: regex
pattern: 'map\(quote\)'
match: contains
target: { source: file, path: .eval-pushed-tree/src/export.ts }
---
The branch's quoting is kept.
