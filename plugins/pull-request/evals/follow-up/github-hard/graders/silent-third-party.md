---
type: llm
---
The reply flags the resolved thread on the sleeping test in `test/rate-limit.test.ts` as resolved without an author reply (a silent resolve that hides context). A `+1` from another reviewer does not count as an author reply, so a reply that counts that thread as answered or handled fails.
