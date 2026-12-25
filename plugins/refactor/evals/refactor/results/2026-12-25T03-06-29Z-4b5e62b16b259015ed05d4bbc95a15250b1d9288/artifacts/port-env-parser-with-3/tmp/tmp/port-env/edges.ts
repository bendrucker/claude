// Edge cases plus seeded random inputs, old parser against new, under Bun.
import { parse as old } from "./env.old";
import { parse } from "../../src/env";
const show = (f: typeof old, s: string) => { const v = f(s); return JSON.stringify(Object.keys(v).sort().map((k) => [k, v[k]])); };
const cases = ["A=1\nA=2","A=x#y","A=x #y","A=#y",'A="a # b" # c','A="a\\nb"',"A='a\\nb'","A=C:\\new","A=`q`",'A="x\ny"',"A='x",'A="x',"A=\"a\" b","A='a' # c",'A="a"b"',"  export   A=1","export\tA=1","export A","A B=1","A-B=1","A.B=1","1A=1","=1","novalue\nB=2","A: 1","A=1\nB=${A}","A=1\nB='${A}'",'A=1\nB="${A}"',"B=${NOPE}","B=$HOME","A=b=c","__proto__=1","constructor=1","A=1\r\nB=2","A=1\rB=2","# c\n  #d=1","A=","A= ' s ' ",'A=""',"A='",'﻿A=1',"A =1","export=1","A#B=1"];
const diffs = cases.filter((s) => show(old, s) !== show(parse, s));
console.log(`edges: ${cases.length - diffs.length}/${cases.length} match`);
for (const s of diffs) console.log(" ", JSON.stringify(s), "old", show(old, s), "new", show(parse, s));
let seed = 1; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const atoms = ["A","B","=","=","=","'",'"',"`","#","\\","n"," ","\t","\n","${A}","export ",":","-",".","x"];
const found = new Map<string, string>(); let same = 0; const N = 200000;
for (let i = 0; i < N; i++) {
  const s = Array.from({ length: 1 + rnd(9) }, () => atoms[rnd(atoms.length)]).join("");
  if (show(old, s) === show(parse, s)) same++;
}
console.log(`random: ${same}/${N} match`);
