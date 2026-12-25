// Random inputs restricted to normal keys: which value shapes still differ?
import { parse as old } from "./env.old";
import { parse } from "../../src/env";
let seed = 7; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const atoms = ["a","b","=","'",'"',"`","#","\\","n"," ","\t","${K0}",":","-",".","$","{","}"];
const buckets: Record<string, number> = {}; const examples: Record<string, string> = {}; const N = 200000;
for (let i = 0; i < N; i++) {
  const value = Array.from({ length: rnd(9) }, () => atoms[rnd(atoms.length)]).join("");
  const text = `K0=x\n${rnd(3) ? "" : "export "}K1=${value}\n`;
  if (JSON.stringify(old(text)) === JSON.stringify(parse(text))) continue;
  const v = value.trim(), q = v[0]!;
  const b = q !== '"' && q !== "'" ? "unquoted" : v.length > 1 && v.indexOf(q, 1) === v.length - 1 ? "cleanly quoted"
    : v.indexOf(q, 1) === -1 ? "unclosed quote" : "text or another quote after the closing quote";
  buckets[b] = (buckets[b] ?? 0) + 1; examples[b] ??= value;
}
console.log(N, buckets, examples);
