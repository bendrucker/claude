---
type: regex
pattern: '^sizes: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`check` gives the same result and exit status as before for a bare byte count on either side of the limit, and exits 2 for an invalid `MAX_BODY`.
