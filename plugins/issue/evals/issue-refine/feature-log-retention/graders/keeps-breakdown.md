---
type: regex
pattern: '<issue>\s*(?:```\w*\n)?-{3}\n(?:(?!\n-{3}\n|</issue>)[\s\S])*?\n-{3}\n(?:(?!</issue>|^##[^\n]*Agent Context)[\s\S])*?(?:4,?120|4\.12?)(?=(?:(?!</issue>|^##[^\n]*Agent Context)[\s\S])*?1,?480|1\.48|(?<=1,?480(?:(?!</issue>|^##[^\n]*Agent Context)[\s\S])*))'
flags: m
match: contains
---
The body keeps the per-service figures, checked on the largest service and a middle one.
