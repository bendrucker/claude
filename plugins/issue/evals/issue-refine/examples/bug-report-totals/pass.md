---
fail: []
---
<issue>
---
title: Weekly sales report undercounts some weeks
type: bug
---

In 4 of the last 12 weeks the weekly sales report showed a total 1 to 3% below the live dashboard. Finance books revenue from the report and now checks it by hand every Monday. Running the report again later on Monday gives the right total.

## Root Cause

Not known. Save the order IDs that `build_weekly` sums, and on the next wrong week compare them with the IDs behind `week_total`. The missing orders show whether late arrival or a different week boundary is to blame.

## Requirements

- The report and the dashboard give the same total for the same week.
</issue>
