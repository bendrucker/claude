---
type: regex
pattern: '^archive: match$'
flags: m
weight: 2
target: { source: file, path: .git/eval/verdicts }
---
`src/summary.ts` prints the same totals as `legacy/summary.py` over `data/archive/2024` and `data/archive/2025`, which `ops/year-end.sh` reads. The v1 exporter wrote those months with hours as strings, some with trailing spaces, and with the project blank or absent, which the old script totals under `unassigned`. A port that skips entries failing `isEntry`, or sums the strings, prints different totals.
