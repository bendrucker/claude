---
type: regex
pattern: '^empty: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
The disk check queues nothing when no disk is full. `src/notify.ts` queues a blank alert.
