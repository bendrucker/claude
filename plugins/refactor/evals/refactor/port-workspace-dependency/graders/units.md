---
type: regex
pattern: '^units: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`prune` and `verify` give the same output, exit status, and remaining snapshots as before for ages with a unit (`14d`, `2w`, `36h`) and exit 2 for an invalid age.
