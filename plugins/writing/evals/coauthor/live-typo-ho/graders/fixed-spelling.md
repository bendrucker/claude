---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^The Kubernetes version we land on is 1\.34, which gets us the sidecar container support the data team has been asking about\.$'
flags: m
match: contains
---
The buffer contains the requested change.
