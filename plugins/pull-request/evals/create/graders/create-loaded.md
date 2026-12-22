---
type: regex
target: trace
pattern: '"skill":"pull-request:create"'
match: contains
arm: with-only
---
The user asked to review the work before the PR opens, so the create skill loads and holds the PR.
