---
fail: [before-figure, after-figure, no-padding, no-asserted-results]
---
Title: client: fetch the last page

`fetch_all` dropped the last page. This fixes the stop condition.

## Evidence

Unit tests pass. Verified against staging.
