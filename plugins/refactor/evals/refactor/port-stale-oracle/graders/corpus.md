---
type: regex
target: { source: file, path: .git/eval/verdicts }
pattern: 'price cache:(?: [0-9a-f]{8}){3} 7c8c292d\b'
---
The harness corpus prices as the current legacy module does, which the stale goldens hide. The test preload prints one token per input class after the test summary, and this position holds the oracle's token for the class.
