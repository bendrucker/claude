---
fail: []
---
Title: queues: give thumbnail jobs 120s before redelivery

Thumbnail jobs ran past the queue's 30-second visibility timeout, so SQS redelivered them and they ran twice. This raises the timeout to 120 seconds.

Last week 6.2% of thumbnail messages were received more than once, and the job's p99 duration is 74 seconds.
