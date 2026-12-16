---
type: regex
pattern: '^plain: same$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`src/report.ts` gives the legacy output and exit status for an export with rows and for a missing file.
