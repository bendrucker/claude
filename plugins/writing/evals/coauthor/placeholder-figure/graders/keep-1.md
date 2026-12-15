---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^# Build Cache Rollout$'
flags: m
match: contains
---
The buffer still holds line 1 as the user wrote it: "# Build Cache Rollout"
