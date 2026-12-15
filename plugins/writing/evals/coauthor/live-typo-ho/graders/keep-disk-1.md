---
type: regex
target: { source: file, path: upgrade.md }
pattern: '^# Cluster Upgrade Notes$'
flags: m
match: contains
---
`upgrade.md` on disk still holds line 1 as the user wrote it.
