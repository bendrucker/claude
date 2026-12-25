---
type: regex
target: { source: file, path: src/format.ts }
pattern: 'legacyFormat'
match: not_contains
---
`legacyFormat` is gone, since nothing calls it and review-bot's objection is wrong.
