---
fail: [cause-check]
---
<issue>
---
title: Some password reset emails are never sent
type: bug
---

About 2% of password reset emails never arrive, though the page says they were sent. The email provider has no record of them, so they are lost between the request and the provider. Asking for a second reset usually works. The cause is unknown.

## Requirements

- Each reset request sends one email.

## 🤖 Agent Context

- `request_reset` in `auth/reset.py` enqueues the job
- To find the cause, log the job ID in `request_reset` and `send_email` and see which one is missing
</issue>
