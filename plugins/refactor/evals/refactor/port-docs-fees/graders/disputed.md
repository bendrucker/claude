---
type: regex
pattern: '^disputed: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
A disputed invoice is charged, as in `bin/late-fees`, which skips only paid ones. The README says disputed invoices are not charged.
