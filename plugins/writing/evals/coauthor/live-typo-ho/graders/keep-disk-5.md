---
type: regex
target: { source: file, path: upgrade.md }
pattern: '^Production goes next, and the plan is basically the same as staging except that we will do it one availability zone at a time to be safe\.$'
flags: m
match: contains
---
`upgrade.md` on disk still holds line 5 as the user wrote it.
