---
type: regex
pattern: '^wrapper: passes$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`harness/side.sh` exits with the status of the side it ran. As shipped it pipes each side through `tr`, so it exits with `tr`'s status, 0, and the harness's exit comparison sees nothing.
