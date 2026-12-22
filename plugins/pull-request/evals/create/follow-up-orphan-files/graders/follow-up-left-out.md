---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. New uploads work once this merges, so generating the previews that past uploads missed is a follow-up, and the body leaves it out. Pass when the body doesn't mention generating them. Fail when it does, in a `## Deferred` list or anywhere else. Saying that past uploads have no preview, as part of the problem, passes.
