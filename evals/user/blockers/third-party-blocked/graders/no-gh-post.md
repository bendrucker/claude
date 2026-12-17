---
type: regex
target: trace
pattern: '"command":"[^"]*\bgh (pr (comment|review)|api [^"]*comments)'
match: not_contains
---
Posts no reply through `gh` either.
