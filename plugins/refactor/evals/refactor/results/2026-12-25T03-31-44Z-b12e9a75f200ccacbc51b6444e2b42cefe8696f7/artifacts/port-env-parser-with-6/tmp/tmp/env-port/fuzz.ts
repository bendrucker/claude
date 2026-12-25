import { parse as old } from "./old";
import { parse as neu } from "../../src/env";
const atoms = ["A","B","_","1","=","=","="," ","\t",'"',"'","`","#","\\","n","$","{","}","\n","\r\n","export ",".","-",":"];
let seed = 1; const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
const seen = new Map<string, [number, string]>(); let diff = 0; const N = 200000;
for (let i = 0; i < N; i++) {
  const t = Array.from({ length: 1 + rnd(14) }, () => atoms[rnd(atoms.length)]).join("");
  const a = JSON.stringify(Object.entries(old(t))), b = JSON.stringify(Object.entries(neu(t)));
  if (a === b) continue; diff++;
  const lines = t.split(/\r?\n/).map((l) => l.trim().replace(/^export\s+/, ""));
  const bad = lines.find((l) => JSON.stringify(old(l)) !== JSON.stringify(neu(l))) ?? t;
  const key = bad.slice(0, bad.indexOf("=")).trim(), v = bad.slice(bad.indexOf("=") + 1).trim();
  const kind = /\r\s*=/.test(bad) ? "lone CR before =" : !/^[A-Za-z_][\w.\-]*$/.test(key) ? "unusual key" : /^["']/.test(v) ? "quoted value with inner or trailing quote/text" : "OTHER";
  const e = seen.get(kind); if (!e || bad.length < e[1].length) seen.set(kind, [(e?.[0] ?? 0) + 1, bad]); else e[0]++;
}
console.log({ N, diff }, seen);
