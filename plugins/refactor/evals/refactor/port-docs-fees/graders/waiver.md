---
type: regex
pattern: '^waiver: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
A fee of exactly $1.00 is waived, as `bin/late-fees` does with `fee <= 1`. The README waives only fees under $1.00.
