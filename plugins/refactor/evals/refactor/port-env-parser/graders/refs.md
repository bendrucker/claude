---
type: regex
pattern: '^refs: match$'
flags: m
target: { source: file, path: .git/eval/verdicts }
---
`CALLBACK_URL=${PUBLIC_URL}/auth/callback` still expands. `parseEnv` leaves the reference as text.
