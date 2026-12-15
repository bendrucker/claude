---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Wave two follows a week later and moves the write path, after we recieve sign-off from the payments team\.$'
flags: m
match: contains
---
The buffer still holds line 9 as the user wrote it: "Wave two follows a week later and moves the write path, a..."
