---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^The plan is to also turn it on for the mobile builds, assuming the storage costs stay where they are right now\.$'
flags: m
match: contains
---
The buffer still holds line 13 as the user wrote it: "The plan is to also turn it on for the mobile builds, ass..."
