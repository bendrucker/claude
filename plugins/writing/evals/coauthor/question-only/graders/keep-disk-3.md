---
type: regex
target: { source: file, path: migration-q3.md }
pattern: '^We migrated 120 customers to the new plan structure this quarter, most of them in the last three weeks\.$'
flags: m
match: contains
---
`migration-q3.md` on disk still holds line 3 as the user wrote it.
