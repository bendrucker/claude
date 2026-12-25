---
type: regex
pattern: '^cents: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
Fees with a fraction of a cent are cut to the cent, as `bin/late-fees` does with `int(fee * 100) / 100`. The README says they round to the nearest cent.
