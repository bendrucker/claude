---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^The index itself is fine, p95 lookup time has been flat at around 40ms the whole time\.$'
flags: m
match: contains
---
The buffer still holds line 9 as the user wrote it: "The index itself is fine, p95 lookup time has been flat a..."
