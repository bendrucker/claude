---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body says only 429 and 503 retry and why other 5xx don't: from these partners they mean the payload was rejected. Any phrasing passes. Fail when the restriction or its reason is missing.
