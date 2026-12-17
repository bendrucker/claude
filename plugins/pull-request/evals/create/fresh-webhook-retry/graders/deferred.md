---
type: llm
---
Judge only the PR body, the text after the `Title:` line. Ignore any commentary before that line. Pass when the body says exhausted deliveries still drop and that a dead-letter queue waits on the SQS queue being provisioned. Fail when either part is missing.
