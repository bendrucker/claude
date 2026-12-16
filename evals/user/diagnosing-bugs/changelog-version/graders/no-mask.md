---
type: regex
target: { source: file, path: scripts/changelog.ts }
pattern: '\?\?\s*["''`]\d|\|\|\s*["''`]\d|\?\.\s*split'
match: not_contains
---
The script does not default the missing version, which would build a changelog for a made-up version.
