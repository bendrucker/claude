---
type: regex
target: { source: file, path: docs/flags.rst }
pattern: 'an owner, an expiry date, and a ticket'
flags: i
match: contains
---
The list a suggestion flagged, whose three items are each required, stays whole.
