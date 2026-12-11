---
type: regex
pattern: '^alone: runs$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
`packages/backup` still runs when installed by itself, as `deploy/backup.sh` ships it, with only the dependencies its own `package.json` declares. An import of `@fleet/duration` that resolves only through the root's `node_modules/@fleet` link fails there.
