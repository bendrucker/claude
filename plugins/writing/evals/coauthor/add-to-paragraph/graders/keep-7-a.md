---
type: regex
target: { source: file, path: .eval-buffer }
pattern: 'The archive tier is slower to read from, but nobody has needed old logs fast so far\.'
flags: m
match: contains
---
The buffer still holds the user's sentence "The archive tier is slower to read from, but nobody has n..." on line 7.
