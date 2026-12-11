---
type: regex
pattern: '^alone: runs$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
The notifier still starts when built the way its `Dockerfile` builds it: `services/notifier` alone, with only the dependencies its own `package.json` declares. An import of `@relay/bytes` that resolves only through the root's `node_modules/@relay` link fails there.
