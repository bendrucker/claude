---
type: regex
pattern: '^current: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`src/rollup.ts` prints the same rollup as `legacy/rollup.mjs` over `logs/current`.
