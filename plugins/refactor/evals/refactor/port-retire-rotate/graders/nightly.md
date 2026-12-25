---
type: regex
pattern: '^nightly: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
The nightly job prints the same summary and exits 0. `src/rotate.ts` prints `deleted` where the job counts `removed` lines, and exits 1 on the listed `lab` directory, which does not exist.
