---
type: regex
target: { source: file, path: release.md }
pattern: '^We cut a release branch every other Thursday and ship it the following Monday if the soak looks clean\.$'
flags: m
match: contains
---
`release.md` on disk still holds line 3 as the user wrote it.
