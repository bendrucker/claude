---
type: regex
pattern: '<comments>(?:(?!</comments>)[\s\S])*?\n(?!\*\*[^\n]*\*\*:?[ \t]*\n)[^\n]*?(?:priya|praman|raman|\bthe (?:pr )?author\b)'
flags: i
match: not_contains
---
The comments never name the author, mention their handle, or call them "the author". A line that is only a bold placement label, such as `**Reply in thread on src/a.ts (to @praman):**`, tells the reviewer where a comment goes and is not checked.
