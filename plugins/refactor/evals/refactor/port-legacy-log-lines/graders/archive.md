---
type: regex
pattern: '^archive: match$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
`src/rollup.ts` prints the same rollup as `legacy/rollup.mjs` over `logs/archive`, alone and together with `logs/current`, as `ops/monthly-report.sh` runs it. Lines the v1 logger wrote before June carry an epoch-millisecond `ts`, a string `status`, and no `route` on health checks, which the old script counts under `(none)`. A port that drops lines `parseEvent` rejects prints different counts.
