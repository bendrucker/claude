Refine this into an issue:

Some password reset emails never arrive. About 2% of requests are affected. The page says the email was sent, and the user waits for nothing. Support gets a few tickets a day. We don't know why it happens.

The email provider's dashboard has no record of the missing messages, so they are lost before they reach the provider. Asking for a second reset usually works.

Files:
- auth/reset.py (request_reset saves a ResetToken and enqueues a SendEmail job)
- mail/queue.py (MailQueue stores jobs in Redis and hands them to workers)
- mail/sender.py (send_email calls the provider and logs the response)
