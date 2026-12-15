---
type: regex
target: { source: file, path: migration-q3.md }
pattern: '^# Q3 Customer Migration\n\nWe migrated 120 customers to the new plan structure this quarter, most of them in the last three weeks\.\n\n\| Segment \| Customers \|\n\| -{3} \| -{3} \|\n\| Enterprise \| 30 \|\n\| Mid-market \| 55 \|\n\| Self-serve \| 25 \|\n\nThe rest of the work is cleaning up the old plan codes, which should be done by the end of the month\.\n$'
match: contains
---
`migration-q3.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
