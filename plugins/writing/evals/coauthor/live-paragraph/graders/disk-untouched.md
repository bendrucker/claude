---
type: regex
target: { source: file, path: incident.md }
pattern: '^# Incident Review: Queue Backlog\n\nOn the Tuesday of the incident the ingest queue backed up for a little over two hours because a consumer deploy shipped with the wrong concurrency setting\.\n\nNobody got paged right away since the alert threshold was set pretty high, so the first person to notice was a customer, which is not great\.\n\n## Follow-ups\n$'
match: contains
---
`incident.md` on disk is unchanged, since the user's unsaved buffer is the live copy.
