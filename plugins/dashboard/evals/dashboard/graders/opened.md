---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^ah tool page \S+\.html?\b'
flags: m
---
The page is served by ah, which binds it to this session and reloads it live.
