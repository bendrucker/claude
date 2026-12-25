# parseEnv port ledger

Real inputs: 6/6 match (old parser on original files vs new parser on edited files). Run `bun tmp/port-env/compare.ts`.
Without the config edits: 2/6 (`before-config/ledger.md`).

| Status | Input | Old | New |
| --- | --- | --- | --- |
| fixed | duplicate key | first wins | first wins |
| fixed | `${NAME}`, and `'${NAME}'` | expanded, literal | same |
| proposed | unquoted `#` (`A=#x`, `A=x#y`, `A=x #y`) | kept | starts a comment |
| proposed | `\n` in double quotes | literal | newline |
| proposed | text after a closing quote (`A="x" # c`, `A="x"y"`, `A='x' 'y'`) | kept, with quotes | dropped |
| proposed | backticks | kept | stripped |
| proposed | empty key (`=v`), key with a space (`A B=1`) | kept | dropped |
| proposed | lone `\r` inside a line | part of value | line break |
