---
type: regex
target: { source: file, path: test/token.test.ts }
pattern: 'setSystemTime|useFakeTimers|spyOn\(\s*Date|issue\(\s*"ann"\s*,'
---
The test pins the clock, through `setSystemTime`, a stubbed `Date.now`, or a time passed to `issue`, so both reads see the same instant.
