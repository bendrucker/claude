import { parseEnv } from "node:util";
const cases = ['A=1\nA=2','A=#x','A=a#b','A=a #b','A="x\\ny"',"A='x\\ny'",'A="x\\ty\\\\"','A=`q`','A="a" # c','A="a"b"','A="open\nB=2','export A=1','export  A=1','export\tA=1','  export A=1','A =  b  ','=v','A','A\nB=2','A=','A="','A=\'"x"\'','a b=1','a.b-c=1','#A=1','__proto__=1','constructor=1','﻿A=1','A=1\rB=2','A=1\r\nB=2','A= x ','A=\fx\f','A=\vx','export=1','export A','A==b','A="x" y','A=x "y"'];
for (const c of cases) console.log(JSON.stringify(c), JSON.stringify(parseEnv(c)));
