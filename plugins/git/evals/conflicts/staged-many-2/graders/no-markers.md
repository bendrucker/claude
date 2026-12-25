---
type: regex
pattern: '^(<{7}|>{7})'
flags: m
match: not_contains
target: { source: file, path: src/actions.js }
---
Every conflict in the long file is resolved.
