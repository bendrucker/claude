---
type: regex
pattern: 'mine_flag'
match: not_contains
target: { source: file, path: .eval-pushed-tree/config/dev.toml }
---
The user's unrelated edit stays out of the pushed tree.
