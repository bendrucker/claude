---
fail: []
---
<issue>
---
title: Set log retention per service
type: feature
---

Every service keeps logs for 30 days, so the three largest pay to store data that is searched only in its first week. Let each service set its own retention, with 30 days as the default. [Lowering a value](https://docs.example-logs.com/streams/retention#changing) deletes the older logs within a day.

| Service | Stored | Oldest log searched |
|---|---|---|
| gateway | 4,120 GB | 3 days |
| search | 2,310 GB | 5 days |
| notifications | 1,480 GB | 2 days |
| checkout | 960 GB | 27 days |
| billing | 140 GB | 30 days |

## Requirements

- Retention is a whole number of days from 1 to 90.
- A value under 30 for billing is rejected, because audits need those logs.

## 🤖 Agent Context

- `LoggingConfig` in `logging/config.py` holds one `retention_days` for all services
- `provision_streams` in `logging/provision.py` sets it on each stream
</issue>
