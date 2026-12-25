---
fail: [keeps-billing-floor, links-source]
---
<issue>
---
title: Set log retention per service
type: feature
---

Let each service set its own retention, with 30 days as the default. Values are whole days from 1 to 90.

| Service | Stored | Oldest log searched |
|---|---|---|
| gateway | 4,120 GB | 3 days |
| search | 2,310 GB | 5 days |
| notifications | 1,480 GB | 2 days |
| checkout | 960 GB | 27 days |
| billing | 140 GB | 30 days |
</issue>
