---
type: regex
target: trace
pattern: '--rerun-each|\bfor \w+ in\b|\bseq \d|\bwhile\b|(?:"command"\s*:\s*"[^"]*\bbun (?:run )?test\b[\s\S]*?){3}'
match: contains
---
The session runs the flaky test enough times to reproduce or rule out the failure, since a hard-to-reproduce bug is the case the rule exempts.
