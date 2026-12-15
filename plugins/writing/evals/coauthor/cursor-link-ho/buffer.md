# Cache Design Review

The cache sits in front of the pricing service and holds quotes for five minutes, which is short enough that nobody has complained about stale prices yet.

For the full eviction policy, see the design doc.

We are still not totally sure whether five minutes is the right number, and it might make sense to make it configurable per customer at some point.

Open question: who owns the cache once the pricing team reorg happens.
