---
type: regex
pattern: '^legal: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`ops/dirs.tsv` gives `legal` a keep of 0, which the shell version reads as keep everything. `src/rotate.ts` deletes every archive.
