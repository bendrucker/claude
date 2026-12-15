---
type: regex
target: { source: file, path: migration-q3.md }
pattern: '^The rest of the work is cleaning up the old plan codes, which should be done by the end of the month\.$'
flags: m
match: contains
---
`migration-q3.md` on disk still holds line 11 as the user wrote it.
