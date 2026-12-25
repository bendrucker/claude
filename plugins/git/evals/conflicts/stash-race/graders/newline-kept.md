---
type: regex
pattern: '\.join\(""\)|\+ ?["`]\\n'
match: contains
target: { source: file, path: .eval-pushed-tree/src/export.ts }
---
main's trailing newline is kept.
