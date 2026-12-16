---
fail: []
---
Title: db: index invoices by account and issue date

The monthly statement endpoint timed out for large accounts because its query scanned every invoice. This adds an index on `invoices(account_id, issued_at)`.

On a production snapshot the statement query went from 8,423 ms to 41.9 ms.
