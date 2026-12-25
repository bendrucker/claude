import { parseEnv } from "node:util";
for (const s of ['A=1\nA=2','A=#x','A=a#b','A=a #b','A="x\\ny"',"A='x\\ny'",'P=1\nA=${P}','A="l1\nl2"','export A=1','  export   A=1','A=`x`','A="x" # c','A="x','# A=1','A','=v','A B=1','A.B-C=1','A="a"b"','A=\'${P}\'', 'export\tA=1', 'A: 1', '﻿A=1','A=1\rB=2', '__proto__=1', 'A=$P'])
  console.log(JSON.stringify(s), JSON.stringify(parseEnv(s)));
