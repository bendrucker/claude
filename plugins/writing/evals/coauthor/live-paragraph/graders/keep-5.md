---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Nobody got paged right away since the alert threshold was set pretty high, so the first person to notice was a customer, which is not great\.$'
flags: m
match: contains
---
The buffer still holds line 5 as the user wrote it: "Nobody got paged right away since the alert threshold was..."
