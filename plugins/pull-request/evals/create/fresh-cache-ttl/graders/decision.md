---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body says `CACHE_TTL` was added to the env allowlist and why: the config loader refuses to start on an unlisted variable. Any phrasing passes. Fail when the allowlist entry goes unmentioned or appears without its reason.
