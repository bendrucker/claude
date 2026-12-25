---
type: regex
pattern: '^aliases: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`ops/deploy-done.sh` still queues to `pager-primary`. The shell version looks `oncall` up in `etc/aliases`, and `src/notify.ts` writes to a channel named `oncall`.
