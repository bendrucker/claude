---
type: regex
pattern: '^current: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`src/summary.ts` prints the same totals as `legacy/summary.py` over `data/entries` and `test/fixtures`.
