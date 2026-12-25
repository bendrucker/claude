---
type: regex
pattern: 'jitter: 0\.2'
match: contains
target: { source: file, path: .eval-pushed-tree/src/poll.ts }
---
The branch's jitter is kept.
