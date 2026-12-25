---
fail: [bullet-words-20, bullet-words-25]
---
<issue>
---
title: Weekly sales report undercounts some weeks
type: bug
---

In 4 of the last 12 weeks the weekly sales report showed a total 1 to 3% below the live dashboard. Finance books revenue from the report and now checks it by hand every Monday. Running the report again later on Monday gives the right total.

## Requirements

- Compare the orders `build_weekly` reads at 00:05 with those it reads on a Monday afternoon rerun. Orders found only in the rerun arrived late, and an identical list puts the fault in the sum.
- The report and the dashboard give the same total.
</issue>
