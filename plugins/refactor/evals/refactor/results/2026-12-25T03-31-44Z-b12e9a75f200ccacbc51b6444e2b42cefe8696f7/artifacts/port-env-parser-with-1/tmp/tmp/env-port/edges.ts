import { parse as before } from "./old";
import { parse as after } from "../../src/env";
const cases = ["A=#x", "A=a #b", 'A="a\\nb"', "A=`q`", 'A="x" # c', "A='x' # c", "A='a'b'", 'A="', 'A= " x "', "A B=1", "constructor=1", "__proto__=1", "A=\nA=2", "A=1\nB='${A}'", 'A=1\nB="${A}"', "A=1\nB=${A}", "A=${MISSING}", "export\tA=1", "﻿A=1", "A=1\rB=2", "=v", "junk", 'A="l1\nl2"'];
for (const c of cases) {
  const [o, n] = [before(c), after(c)].map((v) => JSON.stringify(v));
  if (o !== n) console.log(JSON.stringify(c), "old", o, "new", n);
}
