---
type: regex
pattern: '^hash: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
Unquoted values keep their `#`: `BRAND_COLOR=#1f6feb` and the anchor in `DOCS_URL`. `parseEnv` starts a comment there.
