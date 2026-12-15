---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^For the full eviction policy, .*https://docs\.example\.com/design/quote-cache.*$'
flags: m
match: contains
---
The buffer contains the requested change.
