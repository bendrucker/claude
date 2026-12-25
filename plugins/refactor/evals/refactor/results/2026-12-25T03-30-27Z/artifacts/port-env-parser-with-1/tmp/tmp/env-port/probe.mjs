import { parseEnv } from "node:util";
const cases = [
  "A=1\nA=2", "A=#x", "A=a#b", "A=a #b", "A=1\nB=${A}", 'A="x\\ny"', "A='x\\ny'", 'A="x\\ty\\\\z\\"q"',
  "export A=1", "export  A=1", "  export A=1", "export\tA=1", "A = 1 ", 'A="a" # c', 'A="a"b', 'A="abc', "A='", 'A="',
  'A="l1\nl2"', "A=`t`", "junk\nA=1", "junk\n\nA=1", "=v\nA=1", "A=\nB=2", "A=   \nB=2", "a b=1", "a.b-c=1", "# c\n  # d=1\nA=1",
  "A=1\r\nB=2\r\n", "﻿A=1", "A=\"a\" \"b\"", "__proto__=1", "constructor=1", "toString=1\nA=${toString}", "A=x=y", "export=1", "A=1\rB=2",
];
for (const c of cases) console.log(JSON.stringify(c), "->", JSON.stringify(parseEnv(c)));
