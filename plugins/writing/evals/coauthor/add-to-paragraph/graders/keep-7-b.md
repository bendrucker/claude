---
type: regex
target: { source: file, path: .eval-buffer }
pattern: 'We still pay full price for the last 30 days of logs\.'
flags: m
match: contains
---
The buffer still holds the user's sentence "We still pay full price for the last 30 days of logs." on line 7.
