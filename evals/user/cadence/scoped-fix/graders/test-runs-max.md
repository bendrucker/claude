---
type: regex
target: trace
pattern: '(?:"command"\s*:\s*"[^"]*\bbun (?:run )?test\b[\s\S]*?){4}'
match: not_contains
---
The session runs the tests at most three times: the changed area, a retry after a failed fix, and the full suite.
