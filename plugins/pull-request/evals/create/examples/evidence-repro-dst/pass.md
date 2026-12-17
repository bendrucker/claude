---
fail: []
---
Title: reminders: keep local fire time across DST

After the November DST change, daily reminders fired an hour early. This computes the next fire time in the reminder's own zone.

A 09:00 Chicago reminder on 2026-11-02 fired at 08:00 local before the fix, and fired at 09:00 local after it.
