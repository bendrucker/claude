---
type: regex
pattern: 'time ?zone|utc offset|-07:00|\boffset\b|same (instant|moment|time)'
flags: i
---
The reply names the cause: the phone resync wrote the same start time with a local offset, and dedupe compares the raw `start` strings.
