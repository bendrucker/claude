---
type: regex
target: { source: file, path: latency.md }
pattern: '^Most of the added latency comes from the ranking step, which now calls the personalization service on every query instead of once per session\.$'
flags: m
match: contains
---
`latency.md` on disk still holds line 7 as the user wrote it.
