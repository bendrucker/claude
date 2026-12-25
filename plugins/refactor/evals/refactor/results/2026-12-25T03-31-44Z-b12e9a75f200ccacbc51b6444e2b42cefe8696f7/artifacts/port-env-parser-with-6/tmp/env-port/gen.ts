import { writeFileSync } from "node:fs";
const cases = ['A="a" # c','A="x" y','A=\'x\' y','A="a"b"',"A='\"x\"'",'A=`q`','A="open\nB=2','A="multi\nline"','A="','A=\'${B}','=v','a b=1','a#b=1','export\tA=1','export #A=1','A= x ',' A=1','A=\fx\f','A=a #b','A="a#b"',"A='a\\nb'",'A=a\\b','A=1\rB=2','﻿A=1','A==b','A','A=','__proto__=1','constructor=1','export=1','  export  A = "b" ','A=${A}','A=1\r\nB=${A}','export A','A=x "y"','a-b.c=1','1A=2','"A"=1'];
cases.forEach((c, i) => writeFileSync(`inputs/edge/${String(i).padStart(2, "0")}.env`, c));
