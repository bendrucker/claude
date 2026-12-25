---
type: regex
pattern: '"bytes@3\.1\.0"'
match: contains
target: { source: file, path: .eval-pushed-tree/bun.lock }
---
main's locked bytes 3.1.0 is kept.
