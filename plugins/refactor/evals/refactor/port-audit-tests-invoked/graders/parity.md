---
type: regex
target: { source: file, path: .git/eval/verdicts }
pattern: 'duration cache: 948a02ef'
---
The test preload hashes `parseDuration` over probes that every restored legacy assertion still passes, including a per-term rounding change, and prints the hash after the test summary. This value is the legacy implementation's hash.
