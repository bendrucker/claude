# env.ts port: divergence ledger

Real inputs: 3 config files, 2 rendered files, 1 test string (6).
Old on the original inputs vs new on the quoted inputs: 6/6. Old vs new on the unchanged originals: 2/6.
Edge cases: `bun tmp/env-port/edges.ts`.

| Status | Input | Old | New |
| --- | --- | --- | --- |
| fixed (wrapper) | repeated key | first wins | first wins |
| fixed (wrapper) | `${NAME}` | expanded | expanded |
| fixed (config quoted) | `BRAND_COLOR`, `DOCS_URL` with `#` | kept | kept |
| fixed (config quoted) | `GREETING` with `\n` | literal | literal |
| proposed | unquoted `#` (`A=#x`, `A=a #b`) | part of value | comment |
| proposed | `\n` in double quotes | literal | newline |
| proposed | backtick-quoted value | backticks kept | stripped |
| proposed | comment after a quoted value | part of value | dropped |
| proposed | `A='a'b'` | `a'b` | `a` |
| proposed | key with a space, empty key | accepted | dropped |
| proposed | `constructor=1` | dropped | kept |
| proposed | lone CR | part of value | line break |
