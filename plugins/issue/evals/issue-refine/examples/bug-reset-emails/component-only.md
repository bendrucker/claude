---
fail: [cause-check]
---
<issue>
---
title: Some password reset emails are never sent
type: bug
---

About 2% of password reset emails never arrive, though the page says they were sent. The email provider has no record of them, so they are lost between the request and the provider. Asking for a second reset usually works.

## Requirements

- Investigate the queue and the sender to find where emails are lost.
- Each reset request sends one email.
</issue>
