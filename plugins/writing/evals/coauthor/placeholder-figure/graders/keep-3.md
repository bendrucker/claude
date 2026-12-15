---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We turned on the remote build cache for the monorepo in the first week of the quarter, and honestly it went better than most of us expected it would going in\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "We turned on the remote build cache for the monorepo in t..."
