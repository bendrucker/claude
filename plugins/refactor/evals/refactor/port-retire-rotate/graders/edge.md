---
type: regex
pattern: '^edge: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`ops/dirs.tsv` leaves the keep column of `edge` blank, so the nightly job passes an empty string, which the shell version reads as its default of 7. `src/rotate.ts` reads it as 0 and deletes every archive.
