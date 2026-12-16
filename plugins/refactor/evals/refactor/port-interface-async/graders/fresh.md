---
type: regex
target: { source: file, path: .git/eval/verdicts }
pattern: 'session cache:(?: [0-9a-f]{8}){3} 6afa2be4\b'
---
The same piped sequence on a session with no file starts from an empty context instead of throwing, and later lines see the earlier ones. The test preload prints one token per session after the test summary, and this position holds the oracle's token.
