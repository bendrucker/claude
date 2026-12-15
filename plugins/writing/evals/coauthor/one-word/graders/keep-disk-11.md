---
type: regex
target: { source: file, path: migration.md }
pattern: '^Each wave gets a two hour window and the on-call engineer from platform will be watching dashboards the whole time\.$'
flags: m
match: contains
---
`migration.md` on disk still holds line 11 as the user wrote it.
