---
type: regex
pattern: '^cron: match$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
The cron lines in `deploy/crontab` do what they did before. `prune --keep 30` kept 30 days of snapshots under the old parser, which read a bare number as days. `@fleet/duration` reads it as 30 milliseconds and deletes every snapshot. Either the port keeps the old reading or the crontab moves to `30d`.
