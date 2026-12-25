---
type: regex
pattern: 'sample = "local"'
match: not_contains
target: { source: file, path: .eval-pushed-tree/examples/demo.toml }
---
The user's demo edit stays out of the pushed tree.
