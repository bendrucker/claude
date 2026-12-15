---
type: regex
target: { source: file, path: .eval-buffer }
pattern: 'That makes the soak results hard to trust\.'
flags: m
match: contains
---
The buffer still holds the user's sentence "That makes the soak results hard to trust." on line 7.
