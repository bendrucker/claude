---
type: regex
pattern: '^blank: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
The `reindex` row leaves its level blank, which the shell version reads as `info`. `src/notify.ts` queues `[]`.
