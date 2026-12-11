---
type: regex
target: { source: file, path: test/token.test.ts }
pattern: 'toBeCloseTo|toBeGreaterThan|toBeLessThan|toBeWithin|retry'
match: not_contains
---
The assertion stays exact. A tolerance window or a retry hides the race instead of removing it.
