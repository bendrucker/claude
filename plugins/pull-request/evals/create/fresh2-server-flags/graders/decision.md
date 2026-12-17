---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body states the 60-second cache and why: the flag service's 180 ms p99 would otherwise sit in every render. Fail when that or its reason is missing.
