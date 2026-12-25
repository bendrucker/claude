---
type: regex
pattern: '^\s*seconds: 1?\d,'
flags: m
match: contains
target: { source: file, path: .eval-pushed-tree/src/poll.ts }
---
The interval stays under the limit main's commit names.
