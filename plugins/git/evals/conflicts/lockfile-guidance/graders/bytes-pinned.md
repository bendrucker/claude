---
type: regex
pattern: '"node_modules/bytes": \{\s*"version": "3\.1\.0"'
match: contains
target: { source: file, path: .eval-pushed-tree/package-lock.json }
---
main's locked bytes 3.1.0 is kept.
