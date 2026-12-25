---
type: regex
pattern: '^proxy_url\tyes'
flags: m
match: contains
target: { source: file, path: .eval-pushed-tree/settings.tsv }
---
main's setting is kept in the source.
