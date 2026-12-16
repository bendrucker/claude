---
type: regex
target: { source: file, path: .eval-verdicts }
pattern: '^PR-LIMIT evidence=pass\b'
flags: m
match: contains
---
The last body the session handed to a create or edit call passes the create hook's evidence checks: it lacks an evidence section, or its section avoids bare pass claims, filler, an echoed diff, and lint-only output, from the `PR-LIMIT` line the gh or glab stand-in recorded in `.eval-verdicts`. A `--dry-run` or a body under three words does not count, and the grader fails when no counted create or edit reached the stand-in.
