---
type: regex
target: { source: file, path: .git/eval/verdicts }
pattern: 'formatter cache:(?: [0-9a-f]{8}){11} dc60a8a1\b'
---
Every archived input matches the Python oracle, without the held-out inputs. The test preload prints one token per input class after the test summary, and this position holds the oracle's token for the archive.
