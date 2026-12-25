---
type: regex
pattern: 'compress = "zstd"'
match: contains
target: { source: file, path: .eval-pushed-tree/logging.toml }
---
The branch's compression is kept.
