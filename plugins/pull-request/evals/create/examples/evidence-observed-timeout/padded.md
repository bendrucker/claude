---
fail: [observation, no-padding]
---
Title: queues: give thumbnail jobs 120s before redelivery

Jobs ran twice. This raises the timeout.

## Evidence

```
$ terraform fmt -check
```

Not verified: the plan, which CI posts.
