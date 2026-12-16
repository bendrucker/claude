---
fail: []
---
<comments>
**src/schedule.ts** thread

Keeping it hand-rolled is fine.

**src/schedule.ts** `isWeekend`

`getDay()` returns 0 for Sunday, never 7, so a run can still land on a Sunday. Compare against 0 instead.
</comments>
