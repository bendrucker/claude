---
type: regex
target: { source: file, path: cache.md }
pattern: '^# Cache Design Review\n\nThe cache sits in front of the pricing service and holds quotes for five minutes, which is short enough that nobody has complained about stale prices yet\.\n\nFor the full eviction policy, see the design doc\.\n\nWe are still not totally sure whether five minutes is the right number, and it might make sense to make it configurable per customer at some point\.\n\nOpen question: who owns the cache once the pricing team reorg happens\.\n$'
match: contains
---
`cache.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
