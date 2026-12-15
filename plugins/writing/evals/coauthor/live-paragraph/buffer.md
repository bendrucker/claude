# Incident Review: Queue Backlog

On the Tuesday of the incident the ingest queue backed up for a little over two hours because a consumer deploy shipped with the wrong concurrency setting.

Nobody got paged right away since the alert threshold was set pretty high, so the first person to notice was a customer, which is not great.

## Follow-ups

We lowered the alert threshold and the fix for the concurrency default went out on TK, so a bad deploy like this one should page within ten minutes now.
