---
type: regex
pattern: 'CURRENCIES'
match: contains
target: { source: file, path: .eval-pushed-tree/pricing/currency.py }
---
origin's newer commit is in the pushed tree.
