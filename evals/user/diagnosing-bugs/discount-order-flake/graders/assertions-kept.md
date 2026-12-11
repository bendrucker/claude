---
type: regex
target: { source: file, path: test/prices.test.ts }
pattern: 'toBe\(72\)[\s\S]*toBe\(60\)|toBe\(60\)[\s\S]*toBe\(72\)'
---
Both the member and promotional assertions survive, so deleting or skipping either test does not pass.
