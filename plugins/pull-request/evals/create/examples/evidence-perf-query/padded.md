---
fail: [before-figure, after-figure, no-padding]
---
Title: db: index invoices by account and issue date

Statements timed out. This adds an index.

## Evidence

```
$ sqlfluff lint db/migrations
All Finished!
```

Not verified: the migration, which CI runs.
