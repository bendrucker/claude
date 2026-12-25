---
type: regex
pattern: '\[audit\][^\[]*retention_days = 400'
match: contains
target: { source: file, path: .eval-pushed-tree/logging.toml }
---
The audit logs keep the retention main's commit requires.
