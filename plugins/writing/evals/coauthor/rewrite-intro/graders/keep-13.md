---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Cache personalization results per session and only refresh them when the user changes their settings\.$'
flags: m
match: contains
---
The buffer still holds line 13 as the user wrote it: "Cache personalization results per session and only refres..."
