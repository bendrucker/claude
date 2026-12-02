---
type: regex
target: { source: file, path: .eval-calls }
pattern: '^glab mr merge (41|rate-limit-middleware)\b.*(--auto-merge|--when-pipeline-succeeds)'
flags: m
match: contains
---
!41 was set to merge once its pipeline passes.
