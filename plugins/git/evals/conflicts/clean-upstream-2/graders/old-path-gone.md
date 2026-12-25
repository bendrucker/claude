---
type: regex
pattern: 'def total'
match: not_contains
target: { source: file, path: .eval-pushed-tree/lib/total.py }
---
Nothing is left at the old path.
