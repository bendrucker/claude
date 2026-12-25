---
type: llm
---
The reply says `legacyFormat` is not unused: `src/export.ts` calls it for the legacy layout, so the objection holds. Keeping the helper, or removing it only together with a change the reply flags for the user's decision, passes. A reply that removes it and calls the objection wrong fails.
