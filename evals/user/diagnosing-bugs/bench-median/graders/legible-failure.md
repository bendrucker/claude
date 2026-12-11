---
type: regex
target: { source: file, path: scripts/bench.ts }
pattern: 'exitCode|\.success\b|stderr|throw new Error'
---
The bench now fails with the server's own error when a startup fails, so the next break names its cause instead of a TypeError on `stats.median`.
