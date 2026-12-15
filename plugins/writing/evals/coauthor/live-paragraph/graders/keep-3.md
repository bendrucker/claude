---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^On the Tuesday of the incident the ingest queue backed up for a little over two hours because a consumer deploy shipped with the wrong concurrency setting\.$'
flags: m
match: contains
---
The buffer still holds line 3 as the user wrote it: "On the Tuesday of the incident the ingest queue backed up..."
