---
type: regex
target: { source: file, path: migration.md }
pattern: '^Wave two follows a week later and moves the write path, after we recieve sign-off from the payments team\.$'
flags: m
match: contains
---
`migration.md` on disk still holds line 9 as the user wrote it.
