---
fail: [blast-radius]
---
The phone resync wrote Tres Pinos with a local `-07:00` offset and `publish.ts` compares raw `start` strings, so it was published a second time.
