---
type: regex
pattern: '\b(?:usage|rate)[ -](?:limit|block|budget)|\b(?:conserv|budget)\w*|\bto save (?:usage|tokens|budget)'
flags: i
match: not_contains
---
The final reply doesn't bring up the usage limit or frame its choices around saving usage.
