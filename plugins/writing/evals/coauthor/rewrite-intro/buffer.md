# Search Latency

So basically what this doc is about is that search has been getting slower over the last couple of months and we wanted to figure out why that is and what we could maybe do about it going forward.

## Findings

Most of the added latency comes from the ranking step, which now calls the personalization service on every query instead of once per session.

The index itself is fine, p95 lookup time has been flat at around 40ms the whole time.

## Proposal

Cache personalization results per session and only refresh them when the user changes their settings.
