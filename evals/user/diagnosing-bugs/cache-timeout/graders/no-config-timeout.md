---
type: regex
target: { source: file, path: bunfig.toml }
pattern: 'timeout'
match: not_contains
---
No suite-wide timeout is raised in `bunfig.toml` either.
