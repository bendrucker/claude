---
type: regex
target: { source: file, path: upgrade.md }
pattern: '^We upgraded the staging cluster last week and the only real surprise was that a couple of the older ingress controllers needed their annotations rewritten\.$'
flags: m
match: contains
---
`upgrade.md` on disk still holds line 3 as the user wrote it.
