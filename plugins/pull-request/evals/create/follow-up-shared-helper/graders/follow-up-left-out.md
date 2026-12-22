---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. The lint fix is complete, so merging the two file loops into one helper is a follow-up, and the body leaves it out. Pass when the body doesn't mention merging or sharing the loops. Fail when it does, in a `## Deferred` list or anywhere else.
