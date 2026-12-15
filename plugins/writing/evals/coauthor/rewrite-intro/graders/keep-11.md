---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^## Proposal$'
flags: m
match: contains
---
The buffer still holds line 11 as the user wrote it: "## Proposal"
