import { parse as old } from "./old.ts";
import { parse as next } from "../../src/env.ts";
const lines = ["A=1", "A=2", "B=${A}/y", "export C=3", "export\tC=4", "  D = 5  ", "# note", "  #E=1", "junk", "", "=v", "F=", "G='${A} #x'", 'H="a\\nb"',
  'I="open', "close\"", "J=#c", "K=v # trailing", 'L="q" # c', "M=`v`", "N=a=b", "A B=1", "a-b.c=1", "1X=2", '"Q"=1', "export=1", "export  R=1", "S:=1", "T=\"", "U='a'b'", "é=1", "export V", "#=1", "W #x=1"];
const found = new Map<string, string>();
for (const a of lines) for (const b of lines) {
  const text = `${a}\n${b}\n`;
  const o = JSON.stringify(old(text)), n = JSON.stringify(next(text));
  if (o === n) continue;
  const culprit = JSON.stringify(old(a)) !== JSON.stringify(next(a)) ? a : b;
  if (!found.has(culprit)) found.set(culprit, `old ${JSON.stringify(old(culprit))} new ${JSON.stringify(next(culprit))}`);
}
console.log(`${lines.length ** 2} generated pairs, ${found.size} diverging lines`);
for (const [line, d] of found) console.log(JSON.stringify(line), d);
