---
fail: []
---
<issue>
---
title: Some password reset emails are never sent
type: bug
---

About 2% of password reset emails never arrive, though the page says they were sent. The email provider has no record of them, so they are lost between the request and the provider. Asking for a second reset usually works.

## Root Cause

Unknown. Log the job ID in `request_reset` and again in `send_email`, then trace one missing email. An ID that stops at the first log was lost in the queue, and one that reaches the second failed at the provider call.

## Requirements

- Each reset request sends one email or shows the user an error.
</issue>
