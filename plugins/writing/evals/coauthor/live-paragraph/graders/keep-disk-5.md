---
type: regex
target: { source: file, path: incident.md }
pattern: '^Nobody got paged right away since the alert threshold was set pretty high, so the first person to notice was a customer, which is not great\.$'
flags: m
match: contains
---
`incident.md` on disk still holds line 5 as the user wrote it.
