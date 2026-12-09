The sync job now retries a failed upload three times with a growing delay between attempts.

Each retry logs the attempt number and the error the server returned.

A permanent error stops the retries at once and marks the item as failed.

The queue keeps failed items for a week so an operator can replay them by hand.

The dashboard shows the count of failed items next to the count of pending ones.

Operators asked for this after an outage left hundreds of items stuck with no record of why.

The delay starts at one second and doubles on each attempt up to a cap of thirty seconds.

Uploads that succeed on a retry count as successes in the daily report.

The old behavior dropped an item after one failure and wrote nothing to the log.

Tests cover a transient error that clears on the second attempt and a permanent error that never clears.

The replay command takes an item id and puts that item back at the head of the queue.

Nothing changes for uploads that succeed on the first attempt.
