import { parseEnv } from "node:util";
for (const s of ["D=https://x.test/start#install", "A=1\nD=https://x.test/start#install", "D=a#b", "B=#1f6feb", "C=${A}/x", "A=1\nC=${A}/x"])
  console.log(JSON.stringify(s), JSON.stringify(parseEnv(s)));
