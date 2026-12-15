---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^\| -{3} \| -{3} \|$'
flags: m
match: contains
---
The buffer still holds line 6 as the user wrote it: "| --- | --- |"
