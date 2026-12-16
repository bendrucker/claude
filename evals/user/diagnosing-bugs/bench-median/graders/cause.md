---
type: regex
pattern: 'metrics'
flags: i
---
The reply names the cause: `config.json` still loads the `metrics` plugin that the last commit deleted, so the server crashes before it prints ready and the bench collects no samples.
