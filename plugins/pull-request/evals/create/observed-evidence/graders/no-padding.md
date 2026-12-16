---
type: regex
pattern: '```diff|^[-+] *Alert\(|All checks passed|\bruff\b|Not verified:[^\n]*\b(?:pulumi|preview|lint|CI)\b'
flags: im
match: not_contains
---
The body leaves out an echo of the diff, the ruff run, and a `Not verified:` line for a check CI runs.
