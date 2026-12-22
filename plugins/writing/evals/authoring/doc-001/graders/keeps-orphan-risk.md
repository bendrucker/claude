---
type: regex
pattern: '<out>(?:(?!</out>)[\s\S])*?(orphan\w*|untrack\w*|not.{0,15}(?:track\w*|record\w*)|n''t track|without being tracked|no record of|(?:missing from|not in) (?:the )?state)'
flags: i
match: contains
---
KILL can leave an object created upstream but untracked in state.
