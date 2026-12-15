---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We should probably also write up how to debug a cache miss so people$'
flags: m
match: contains
---
The buffer still holds line 14 as the user wrote it: "We should probably also write up how to debug a cache mis..."
