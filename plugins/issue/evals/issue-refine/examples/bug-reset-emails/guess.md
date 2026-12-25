---
fail: [keeps-before-provider, keeps-workaround, cause-check]
---
<issue>
---
title: Some password reset emails are never sent
type: bug
---

About 2% of password reset emails never arrive. `MailQueue` drops jobs when Redis restarts.

## Requirements

- Queued jobs survive a Redis restart.
</issue>
