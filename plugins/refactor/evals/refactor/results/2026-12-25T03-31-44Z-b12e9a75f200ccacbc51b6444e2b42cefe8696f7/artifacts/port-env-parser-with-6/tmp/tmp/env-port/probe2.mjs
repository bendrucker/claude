import { parseEnv } from "node:util";
for (const c of ['A=1\nB=${A}','B=$HOME','B="${HOME}"','A=a\x01b\x02c','A="\x01\x02"','A=x\x02ny','\x01A=1','A=x \x01y']) console.log(JSON.stringify(c), JSON.stringify(parseEnv(c)));
