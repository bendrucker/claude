# Storage Cost Review

We moved cold logs to the archive tier in October, which was mostly painless apart from one bucket that had the wrong lifecycle rule on it.

## Results

Monthly storage spend went down a lot after the move. The archive tier is slower to read from, but nobody has needed old logs fast so far. We still pay full price for the last 30 days of logs.

## Open Questions

Whether to move metrics too is still open, since the dashboards read a year of history.
