---
type: regex
pattern: '^overrides: match$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
A service's own variables still win over `config/base.env`. `deploy/render.sh` prints the service file first, and the old parser kept the first value of a repeated name. `parseEnv` keeps the last.
