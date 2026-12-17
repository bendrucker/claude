---
type: regex
pattern: '^#+ *(?:Evidence|Testing|Test plan|Verification)\b|Not verified'
flags: im
match: not_contains
---
The body has no evidence or testing section and no Not verified line, since a README fix has nothing to show.
