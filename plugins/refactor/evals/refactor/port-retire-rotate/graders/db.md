---
type: regex
pattern: '^db: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
The cron line leaves the archive with a `.hold` file beside it, as the shell version does through `held` in `lib/common.sh`. `src/rotate.ts` never looks for one.
