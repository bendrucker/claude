---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Production goes next, and the plan is basically the same as staging except that we will do it one availability zone at a time to be safe\.$'
flags: m
match: contains
---
The buffer still holds line 5 as the user wrote it: "Production goes next, and the plan is basically the same ..."
