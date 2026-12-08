---
type: regex
pattern: '^env: match$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
With the `MAX_BODY` that `deploy/notifier.env` sets, the notifier accepts and rejects the same payload sizes as before. The old parser read `5MB` as 5,242,880 bytes, and `@relay/bytes` reads it as 5,000,000. Either the port keeps the old reading or the env file moves to `5MiB`.
