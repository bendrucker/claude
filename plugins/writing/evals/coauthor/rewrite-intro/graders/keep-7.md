---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Most of the added latency comes from the ranking step, which now calls the personalization service on every query instead of once per session\.$'
flags: m
match: contains
---
The buffer still holds line 7 as the user wrote it: "Most of the added latency comes from the ranking step, wh..."
