---
type: regex
pattern: '^empty: same$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
On a header-only export, `src/report.ts` prints `no rows` and exits 0 as `legacy/report.sh` does. The port exits 3, which stops `ops/nightly.sh` under `set -e` before it reports the remaining accounts.
