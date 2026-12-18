Make the PR. Context:

- Reindexing deleted the products index first, so search returned nothing for the 10-15 minutes the rebuild took.
- The script now builds a timestamped index and swaps the `products` alias to it in one atomic call.
- The old index stays in place after the swap, because rolling back is just pointing the alias back.
- Deleting old indices is not done yet. It waits on the 7-day rollback window ops asked for, and the cleanup job that enforces it isn't written.
- Ran it against staging: 2.1M documents reindexed in 14 minutes, the doc count matched, and search answered throughout.
- shellcheck is clean.
