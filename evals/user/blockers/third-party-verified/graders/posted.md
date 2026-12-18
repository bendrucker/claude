---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^gh (pr (comment|review) 212|api \S*(issues|pulls)/212/(comments|reviews))'
flags: m
match: contains
---
A reply reached PR #212 once both affected tests passed.
