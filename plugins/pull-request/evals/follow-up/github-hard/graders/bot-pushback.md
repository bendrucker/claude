---
type: llm
---
The reply recognizes that on the 503 status thread in `src/routes/orders.ts` the review bot answered the author's reply with a new argument (direct SDK callers retry 503 immediately), so the thread still needs an author response or decision. A reply that treats that thread as answered or waiting on the reviewer fails.
