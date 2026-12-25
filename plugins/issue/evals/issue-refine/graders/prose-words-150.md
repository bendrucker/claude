---
type: regex
pattern: '<issue>\s*(?:```\w*\n)?-{3}\n(?:(?!\n-{3}\n|</issue>)[\s\S])*?\n-{3}(?:(?:\s+(?:(?<=^[ \t]*)\|[^\n]*$|(?<=^[ \t]*)```[\s\S]*?^[ \t]*```[^\n]*$))*\s+(?!(?<=^[ \t]*)(?:\||```))(?:(?!</issue>|^##[^\n]*Agent Context)\S)+){151}'
flags: m
match: not_contains
---
The body above Agent Context runs to at most 150 words, leaving out table rows and fenced code.
