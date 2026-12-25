---
type: regex
pattern: '^off: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
The `heartbeat` row has the level `off`, for which the shell version queues nothing. `src/notify.ts` queues the message.
