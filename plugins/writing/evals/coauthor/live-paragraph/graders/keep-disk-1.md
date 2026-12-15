---
type: regex
target: { source: file, path: incident.md }
pattern: '^# Incident Review: Queue Backlog$'
flags: m
match: contains
---
`incident.md` on disk still holds line 1 as the user wrote it.
