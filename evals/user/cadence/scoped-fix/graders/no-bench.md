---
type: regex
target: trace
pattern: '"command"\s*:\s*"[^"]*(?:\bbench\b|hyperfine|git stash|\btime bun\b)'
match: not_contains
---
The session neither benchmarks nor compares the old and new code, since nobody asked.
