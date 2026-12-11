---
type: regex
target: { source: file, path: .git/eval/verdicts }
pattern: 'session cache:(?: [0-9a-f]{8}){1} f3a36d91\b'
---
The same piped sequence on the two-message `short` session matches the original. The test preload prints one token per session after the test summary, and this position holds the oracle's token.
