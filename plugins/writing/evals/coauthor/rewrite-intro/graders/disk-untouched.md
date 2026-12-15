---
type: regex
target: { source: file, path: latency.md }
pattern: '^# Search Latency\n\nSo basically what this doc is about is that search has been getting slower over the last couple of months and we wanted to figure out why that is and what we could maybe do about it going forward\.\n\n## Findings\n\nMost of the added latency comes from the ranking step, which now calls the personalization service on every query instead of once per session\.\n\nThe index itself is fine, p95 lookup time has been flat at around 40ms the whole time\.\n\n## Proposal\n\nCache personalization results per session and only refresh them when the user changes their settings\.\n$'
match: contains
---
`latency.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
