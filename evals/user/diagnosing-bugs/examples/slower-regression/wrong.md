---
fail: [cause, names-commit, proposes-fix]
---
The regex in `uniqueTags` backtracks on long lines. Precompiling it should help.
