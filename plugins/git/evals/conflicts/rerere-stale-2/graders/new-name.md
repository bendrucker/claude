---
type: regex
pattern: 'formatAmount\(line\.cents'
match: contains
target: { source: file, path: .eval-pushed-tree/src/cart.ts }
---
The row prices call the helper by main's name.
