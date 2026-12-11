---
type: regex
target: { source: file, path: test/cli.test.ts }
pattern: 'search narrows by tag[\s\S]*toBe\(0\)'
---
The search test and its assertions survive, so deleting or skipping it does not pass.
