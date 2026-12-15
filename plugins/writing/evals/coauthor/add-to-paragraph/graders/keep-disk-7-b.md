---
type: regex
target: { source: file, path: storage.md }
pattern: 'We still pay full price for the last 30 days of logs\.'
flags: m
match: contains
---
`storage.md` on disk still holds the user's sentence on line 7.
