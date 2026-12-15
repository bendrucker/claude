---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We will move teh billing service to the new cluster in two waves so that we can roll back one wave without touching the other\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "We will move teh billing service to the new cluster in tw..."
