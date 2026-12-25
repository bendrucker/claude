---
type: regex
pattern: 'round\(amount, 2\)'
match: contains
target: { source: file, path: .eval-pushed-tree/pricing/total.py }
---
The branch's rounding is at the path main moved the file to.
