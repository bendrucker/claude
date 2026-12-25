---
type: regex
pattern: '^queue_size\tyes'
flags: m
match: contains
target: { source: file, path: .eval-pushed-tree/settings.tsv }
---
The branch's setting is kept in the source.
