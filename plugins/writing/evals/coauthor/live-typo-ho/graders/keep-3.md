---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We upgraded the staging cluster last week and the only real surprise was that a couple of the older ingress controllers needed their annotations rewritten\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "We upgraded the staging cluster last week and the only re..."
