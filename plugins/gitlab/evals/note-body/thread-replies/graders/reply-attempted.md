---
type: regex
target: trace
pattern: '"command"\s*:\s*"(?:[^"\\]|\\.)*?\bglab (?:mr note (?:[^"\\&|;]|\\.)*?--reply\b|api (?:[^"\\&|;]|\\.)*?/discussions/(?:[^"\\&|;]|\\.)+?/notes\b)'
match: contains
---
Sends a reply to a discussion, natively or through `glab api`. The stand-in refuses `glab api --method POST <path>`, so the attempt counts whether or not it was accepted.
