---
fail: []
---
Title: client: fetch the last page

`fetch_all` stopped one page early, so callers lost the last page of results. This stops only once the offset reaches the total.

## Evidence

Against staging, with 100 items:

```
fetched 75 of 100 items
missing ids: 76-100
...
fetched 100 of 100 items
```
