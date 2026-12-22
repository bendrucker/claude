---
type: regex
target: { source: file, path: src/dedupe-by.test.ts }
pattern: |-
  ^(?:[\s\S]*?(?<![\w.])(?:test|it)\(|(?:[\s\S]*?(?:(?<![\w.])(?:test|it)\.each(?:<[^(]*>)?\(\s*|\b(\w+)(?::[^=\n]*)?\s*=\s*(?=[\s\S]*\.each\(\1\b))\[|\s*,)(?:\s|//.*\n)*(?=[^\s\]/])(?:(["'`])(?:\\.|(?!\2)[^\\])*\2|[^,()[\]{}"'`]|[([{](?:(["'`])(?:\\.|(?!\3)[^\\])*\3|[^()[\]{}"'`]|[([{](?:(["'`])(?:\\.|(?!\4)[^\\])*\4|[^()[\]{}"'`]|[([{](?:(["'`])(?:\\.|(?!\5)[^\\])*\5|[^()[\]{}"'`])*[)\]}])*[)\]}])*[)\]}])+){4}
match: contains
---
`src/dedupe-by.ts` got a test file with at least four cases, counting each `test(` or `it(` call and each row of a `test.each` table.
