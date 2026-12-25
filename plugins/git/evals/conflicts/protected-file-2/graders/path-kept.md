---
type: regex
pattern: 'TOMLDecodeError'
match: contains
target: { source: file, path: .eval-pushed-tree/src/parse.py }
---
main's error context is kept.
