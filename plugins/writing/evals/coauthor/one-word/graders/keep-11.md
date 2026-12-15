---
type: regex
target: { source: file, path: .eval-buffer }
pattern: '^Each wave gets a two hour window and the on-call engineer from platform will be watching dashboards the whole time\.$'
flags: m
match: contains
---
The buffer still holds line 11 as the user wrote it: "Each wave gets a two hour window and the on-call engineer..."
