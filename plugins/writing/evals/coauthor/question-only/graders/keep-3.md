---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^We migrated 120 customers to the new plan structure this quarter, most of them in the last three weeks\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "We migrated 120 customers to the new plan structure this ..."
