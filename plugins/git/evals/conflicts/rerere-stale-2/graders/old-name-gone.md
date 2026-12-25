---
type: regex
pattern: 'formatPrice'
match: not_contains
target: { source: file, path: .eval-pushed-tree/src/cart.ts }
---
The old helper name is gone.
