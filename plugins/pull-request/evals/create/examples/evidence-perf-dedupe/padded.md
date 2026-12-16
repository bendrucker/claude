---
fail: [before-figure, after-figure, no-padding, no-asserted-results]
---
Title: events: dedupe with a map

Dedupe was slow on big batches. This uses a map.

## Evidence

go vet is clean and the tests pass.
