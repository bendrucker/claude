---
fail: []
---
Title: events: dedupe with a map

Dedupe scanned its output for every event, so large ingest batches spent most of their time there. This tracks seen IDs in a map.

## Evidence

| Batch | Before | After |
| --- | --- | --- |
| 100 events | 9.8 µs | 4.1 µs |
| 10,000 events | 412 ms | 1.9 ms |
