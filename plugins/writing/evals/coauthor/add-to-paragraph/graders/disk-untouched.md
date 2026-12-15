---
type: regex
target: { source: file, path: storage.md }
pattern: '^# Storage Cost Review\n\nWe moved cold logs to the archive tier in October, which was mostly painless apart from one bucket that had the wrong lifecycle rule on it\.\n\n## Results\n\nMonthly storage spend went down a lot after the move\. The archive tier is slower to read from, but nobody has needed old logs fast so far\. We still pay full price for the last 30 days of logs\.\n\n## Open Questions\n$'
match: contains
---
`storage.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
