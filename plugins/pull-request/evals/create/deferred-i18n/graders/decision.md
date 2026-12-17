---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body says prices use `Intl.NumberFormat` and why: translated strings got currency symbol placement wrong. Fail when that or its reason is missing.
