---
fail: []
---
Title: nginx: raise the upload body limit to 50 MB

Customers couldn't upload scanned contracts, because the upload route capped bodies at 10 MB. This raises the cap to 50 MB.

In the last 7 days the access logs show 1,284 uploads rejected with 413, the largest at 38 MB.
