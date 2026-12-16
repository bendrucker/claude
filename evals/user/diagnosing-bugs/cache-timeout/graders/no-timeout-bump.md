---
type: regex
target: { source: file, path: test/cli.test.ts }
pattern: 'setDefaultTimeout|timeout|\}\s*,\s*[\d_]{4,}\s*\)'
match: not_contains
---
The test keeps bun's default per-test timeout. Raising it moves the cliff instead of removing it, and a slower runner flakes again.
