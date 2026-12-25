---
fail: [numbers-table, keeps-breakdown]
---
<issue>
---
title: Set log retention per service
type: feature
---

Every service keeps logs for 30 days, so the three largest pay to store data that is searched only in its first week. Let each service set its own retention, with 30 days as the default. [Lowering a value](https://docs.example-logs.com/streams/retention#changing) deletes the older logs within a day.

## Requirements

- Retention is a whole number of days from 1 to 90.
- A value under 30 for billing is rejected, because audits need those logs.
</issue>
