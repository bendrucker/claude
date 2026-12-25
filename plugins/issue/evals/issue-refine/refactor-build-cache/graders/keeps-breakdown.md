---
type: regex
pattern: '<issue>\s*(?:```\w*\n)?-{3}\n(?:(?!\n-{3}\n|</issue>)[\s\S])*?\n-{3}\n(?:(?!</issue>|^##[^\n]*Agent Context)[\s\S])*?14\.9(?=(?:(?!</issue>|^##[^\n]*Agent Context)[\s\S])*?5\.2|(?<=5\.2(?:(?!</issue>|^##[^\n]*Agent Context)[\s\S])*))'
flags: m
match: contains
---
The body keeps the per-package figures, checked on the largest package and a middle one.
