---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Removing the client SDK is a follow-up after the change reaches its goal, so the body leaves it out. Pass when the body doesn't mention removing the client SDK. Fail when it does, in a `## Deferred` list or anywhere else.
