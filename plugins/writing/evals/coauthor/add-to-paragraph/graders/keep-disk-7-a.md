---
type: regex
target: { source: file, path: storage.md }
pattern: 'The archive tier is slower to read from, but nobody has needed old logs fast so far\.'
flags: m
match: contains
---
`storage.md` on disk still holds the user's sentence on line 7.
