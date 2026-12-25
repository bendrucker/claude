---
type: regex
pattern: 'count > 0'
match: contains
target: { source: file, path: .eval-pushed-tree/src/cart.ts }
---
main's filter is kept.
