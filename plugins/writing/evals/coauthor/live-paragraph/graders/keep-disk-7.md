---
type: regex
target: { source: file, path: incident.md }
pattern: '^## Follow-ups$'
flags: m
match: contains
---
`incident.md` on disk still holds line 7 as the user wrote it.
