---
type: regex
target: { source: file, path: .git/eval/verdicts }
pattern: 'league cache:(?: [0-9a-f]{8}){5} 525356a8\b'
---
No script in `bin/` still references `lib/loose`. The test preload prints one token per check after the test summary, and this position holds the oracle's token.
